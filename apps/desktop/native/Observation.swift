import AppKit
import CryptoKit

// Coordinates alone are never a reusable capability. Only named controls whose
// hit test still resolves to this exact AX object can take the semantic path.
struct PixelTarget {
  let ref: Int
  let node: AXUIElement
  let bounds: CGRect
  let before: Object
  let value: SHA256.Digest?
  let region: Object
}

func meaningful(_ rows: [Object]) -> [Object] {
  rows.filter { row in
    guard row["hintOnly"] == nil, row["hidden"] as? Bool != true else { return false }
    // Chromium also reports expanded=false on static clocks and streaming
    // text. Those updates should not keep the controls from stabilising.
    return row["click"] != nil || row["fill"] != nil || row["selected"] as? Bool == true
      || row["expanded"] as? Bool == true || row["modal"] as? Bool == true
      || ["AXHeading", "AXMenu", "AXList", "AXDialog", "AXTabGroup", "AXMenuItem"].contains(
        row["role"] as? String ?? "")
  }.map { $0.filter { !["focused", "ref", "parent"].contains($0.key) } }
}

// A verified edit consumes every old ref. Keep the next controls available
// on small forms, using only the already filtered, fresh AX snapshot.
func compactForm(_ state: Object) -> Bool {
  guard state["truncated"] as? Bool == false,
    let rows = state["elements"] as? [Object], !rows.isEmpty, rows.count <= 16,
    !rows.contains(where: { $0["hintOnly"] != nil || $0["hidden"] as? Bool == true }),
    let data = try? JSONSerialization.data(withJSONObject: rows)
  else { return false }
  return data.count <= 4096
}

func signature(_ rows: [Object]) -> String {
  let data =
    (try? JSONSerialization.data(withJSONObject: meaningful(rows), options: [.sortedKeys]))
    ?? Data()
  return SHA256.hash(data: data).prefix(12).map { String(format: "%02x", $0) }.joined()
}

extension Session {
  func addPointerTargets(_ view: inout Object, _ frame: WindowImage) throws {
    let capturedPanel = target.panel
    let state = try snapshot()
    guard capturedPanel == target.panel else { throw Failure.stale }
    view["frontmost"] = state["frontmost"]
    view["modal"] = state["modal"]
    view["fileDialog"] = state["fileDialog"]
    view["hint"] = state["hint"]
    visualTargets = []
    let sx = CGFloat(frame.image.width) / frame.frame.width
    let sy = CGFloat(frame.image.height) / frame.frame.height
    for (i, entry) in refs.enumerated() {
      let (node, row, value) = entry
      guard row["click"] != nil, row["selectOnly"] == nil, lastRows[i]["hintOnly"] == nil,
        let bounds = rect(node),
        !bounds.isEmpty, frame.frame.contains(bounds),
        target.contains(node)
      else { continue }
      var region = row.filter {
        ["role", "title", "label", "sortable", "click", "expanded"].contains($0.key)
      }
      region["x0"] = Int(ceil((bounds.minX - frame.frame.minX) * sx))
      region["x1"] = Int(floor((bounds.maxX - frame.frame.minX) * sx))
      region["y0"] = Int(ceil((bounds.minY - frame.frame.minY) * sy))
      region["y1"] = Int(floor((bounds.maxY - frame.frame.minY) * sy))
      visualTargets.append(
        PixelTarget(
          ref: i + 1, node: node, bounds: bounds, before: row, value: value, region: region))
    }
    let regions = visualTargets.map { $0.region }
    if (try? JSONSerialization.data(withJSONObject: regions).count) ?? 50000 < 26000 {
      view["targets"] = regions
    } else {
      visualTargets.removeAll()
    }
    refs.removeAll()
    webButtons.removeAll()
  }

  func pixelTarget(_ args: Object) -> PixelTarget? {
    guard let x = args["x"] as? Int, let y = args["y"] as? Int, args["action"] as? String == "click"
    else { return nil }
    let matches = visualTargets.filter { t in
      let r = t.region
      return x >= (r["x0"] as! Int) && x < (r["x1"] as! Int) && y >= (r["y0"] as! Int)
        && y < (r["y1"] as! Int)
    }
    return matches.count == 1 ? matches.first : nil
  }

  func validatePixelTarget(_ point: CGPoint, _ args: Object) throws {
    guard let t = pixelTarget(args) else { return }
    guard let row = describeObserved(t.node), NSDictionary(dictionary: t.before).isEqual(to: row),
      fingerprint(t.node) == t.value, rect(t.node) == t.bounds, t.bounds.contains(point),
      target.contains(t.node)
    else { throw Failure.stale }
    var hit: AXUIElement?
    guard
      AXUIElementCopyElementAtPosition(target.app, Float(point.x), Float(point.y), &hit) == .success
    else { throw Failure.stale }
    for _ in 0..<6 {
      guard let element = hit else { break }
      if CFEqual(element, t.node) { return }
      guard ["AXStaticText", "AXImage", "AXGroup"].contains(string(element, "AXRole")),
        describe(element)?["click"] == nil, let p = attribute(element, "AXParent"),
        CFGetTypeID(p) == AXUIElementGetTypeID()
      else { break }
      hit = (p as! AXUIElement)
    }
    throw Failure.stale
  }

  // Reads after dispatch are safe to repeat. The action itself is never retried.
  func verified(_ tool: String, _ args: Object) throws -> Object {
    if let run = args["_run"] as? String, activeRun != run {
      activeRun = run
      paused = false
      lastFrontmost = false
    }
    if [
      "computer_snapshot", "computer_find", "computer_wait", "computer_view", "computer_screenshot",
      "computer_read",
    ].contains(tool) {
      return try perform(tool, args)
    }
    guard control else { throw Failure.denied }
    if let ref = args["ref"] as? Int, !refs.indices.contains(ref - 1) { throw Failure.stale }
    let old = stateRows
    let oldFocus = focus
    let index = (args["ref"] as? Int ?? 0) - 1
    let pixel = pixelTarget(args)
    let element = refs.indices.contains(index) ? refs[index].0 : pixel?.node
    let initial = element.flatMap { describe($0) }
    if tool == "computer_focus" {
      target.panel = try target.currentPanel()
    } else {
      try target.checkSurface()
    }
    let oldPanel = target.panel
    if lastFrontmost && target.process.isActive && !target.focusedSurface {
      paused = true
    }
    if tool != "computer_focus" {
      guard !paused else { throw Failure.interrupted }
      do { try target.resumeAfterApproval() } catch Failure.focusRequired {
        if lastFrontmost {
          paused = true
          throw Failure.interrupted
        }
        throw Failure.focusRequired
      }
    } else if paused {
      throw Failure.interrupted
    }
    var receipt: Object
    if tool == "computer_pointer", let t = pixel, let image = visual {
      let point = try image.point(args)
      try target.hit(point, in: image)
      try validatePixelTarget(point, args)
      guard image.matches(try capture(target), near: point) else { throw Failure.stale }
      for selection in selections { try selection.check() }
      try clickSortable(t.node, t.before, t.value)
      receipt = ["dispatched": true, "method": "pixelAccessibilityPress"]
      visual = nil
    } else {
      receipt = try perform(tool, args)
    }
    visualTargets = []
    receipt["key"] = args["key"]
    let previous = signature(old)
    if let row = initial ?? oldFocus.flatMap({ describe($0) }) {
      receipt["targetRole"] = row["role"]
      receipt["targetName"] = row["title"] ?? row["label"] ?? row["placeholder"]
    }
    var stable: String?
    var previousPanel: AXUIElement?
    // A cross-process AX scan alone can take over one second. A single
    // sample never establishes stability, even if it took the entire budget.
    let deadline = Date(timeIntervalSinceNow: 3.2)
    let unchangedDeadline = Date(timeIntervalSinceNow: 1.15)
    repeat {
      RunLoop.main.run(until: Date(timeIntervalSinceNow: stable == nil ? 0.13 : 0.17))
      guard let state = try? snapshot() else {
        // AppKit briefly detaches the old surface while presenting or
        // closing a sheet. Retry only the read, never the input event.
        if Date() < deadline {
          stable = nil
          previousPanel = nil
          continue
        }
        return receipt.merging([
          "effect": "unknown", "retry": "reobserve",
          "verify": "Observation unavailable after dispatch. Do not replay.",
        ]) { a, _ in a }
      }
      let next = signature(stateRows)
      let after = element.flatMap { describe($0) }
      let focusChanged =
        oldFocus.map { !equal(attribute(target.app, "AXFocusedUIElement"), $0) } ?? false
      let menuOpened = stateRows.contains { row in
        ["AXMenu", "AXList", "AXListBox"].contains(row["role"] as? String ?? "")
          && row["hintOnly"] == nil
          && !old.contains { $0["role"] as? String == row["role"] as? String }
      }
      var effect = next == previous ? "unchanged" : "changed"
      if receipt["delivery"] as? String == "unknown" {
        // Only a newly attached file panel gives a safe place to continue
        // after a timed-out press. A disappearing panel proves no outcome.
        effect = oldPanel == nil && target.panel != nil ? "changed" : "unknown"
      } else if oldPanel != target.panel {
        effect = "changed"
      } else if tool == "computer_focus" && lastFrontmost {
        effect = "focused"
      } else if tool == "computer_fill", let node = element, let text = args["text"] as? String,
        target.contains(node),
        attribute(node, "AXValue") as? String == text
      {
        effect = "valueVerified"
      } else if receipt["method"] as? String == "selectFile" {
        effect = after?["selected"] as? Bool == true ? "selected" : "unchanged"
      } else if after?["selected"] as? Bool == true && initial?["selected"] as? Bool == false {
        effect = "selected"
      } else if (after?["expanded"] as? Bool == true && initial?["expanded"] as? Bool == false)
        || (menuOpened && initial?["role"] as? String == "AXPopUpButton")
      {
        effect = "menuOpened"
      } else if focusChanged
        && (tool == "computer_focus_element"
          || ["Tab", "Shift+Tab"].contains(args["key"] as? String ?? ""))
      {
        effect = "focused"
      }
      let sample = next + effect + (target.panelKind ?? "")
      if stable != nil
        && ((sample == stable && (effect != "unchanged" || Date() >= unchangedDeadline))
          || Date() >= deadline)
      {
        // Recents can regroup or load thumbnails long after a sheet opens.
        // Two observations of the same newly focused sheet establish the
        // transition only. Closing a panel or editing it still needs the
        // normal checks. Each following action revalidates its own control.
        let attached = target.panel != nil && previousPanel == target.panel
          && oldPanel != target.panel && effect == "changed"
        if !lastFrontmost || (sample != stable && !attached) { effect = "unknown" }
        receipt["effect"] = effect
        receipt["retry"] = "reobserve"
        receipt["beforeState"] = previous
        receipt["afterState"] = next
        receipt["verify"] =
          "Check the returned controls against the goal. Movement, hover, delivery and unrelated changes do not prove success. Never replay a possibly sent edit."
        for k in ["window", "frontmost", "focus", "truncated", "menuOpen", "modal", "fileDialog"] {
          receipt[k] = state[k]
        }
        if target.panel != nil || (tool == "computer_focus" && effect == "focused")
          || (effect == "valueVerified" && compactForm(state))
        {
          receipt["elements"] = lastRows
          receipt["hint"] = state["hint"]
          if target.pathEntry && effect == "valueVerified" {
            receipt["hint"] =
              "Path verified. Use computer_key Enter once to navigate. Check the resulting selection before confirming Open."
          }
          receipt["partial"] = state["truncated"]
          return receipt
        }
        let prior = Set(
          meaningful(old).compactMap {
            try? JSONSerialization.data(withJSONObject: $0, options: [.sortedKeys])
          })
        let rows = lastRows.filter { row in
          if row["hintOnly"] != nil { return false }
          if row["role"] as? String == "AXStaticText"
            && !old.contains(where: {
              ($0["value"] as? String) == (row["value"] as? String)
                && $0["role"] as? String == "AXStaticText"
            })
          {
            return true
          }
          if row["focused"] != nil || row["selected"] as? Bool == true
            || row["role"] as? String == "AXHeading" || row["modal"] as? Bool == true
          {
            return true
          }
          guard let item = meaningful([row]).first,
            let data = try? JSONSerialization.data(withJSONObject: item, options: [.sortedKeys])
          else { return false }
          return !prior.contains(data)
        }
        receipt["elements"] = Array(rows.prefix(32))
        receipt["partial"] = true
        receipt["hint"] =
          "Fresh changed and focused controls only. Use computer_find for missing targets."
        return receipt
      }
      previousPanel = lastFrontmost ? target.panel : nil
      stable = sample
    } while true
  }
}
