import AppKit
import CryptoKit
import ScreenCaptureKit

typealias Object = [String: Any]
enum Failure: String, Error {
  case notLaunched = "COMPUTER_LAUNCH_REQUIRED"
  case unavailable = "COMPUTER_WINDOW_UNAVAILABLE"
  case focusRequired = "COMPUTER_FOCUS_REQUIRED"
  case interrupted = "COMPUTER_USER_SWITCH"
  case stale = "COMPUTER_STALE_SNAPSHOT"
  case denied = "COMPUTER_ACCESS_DENIED"
  case unknown = "COMPUTER_ACTION_UNKNOWN"
  case unsupported = "COMPUTER_UNSUPPORTED"
  case screen = "COMPUTER_SCREEN_PERMISSION"
}

func attribute(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
  var value: CFTypeRef?
  guard AXUIElementCopyAttributeValue(element, key as CFString, &value) == .success else {
    return nil
  }
  return value
}
func string(_ element: AXUIElement, _ key: String) -> String {
  String(((attribute(element, key) as? String) ?? "").prefix(240))
}
func equal(_ value: CFTypeRef?, _ element: AXUIElement) -> Bool {
  guard let value else { return false }
  return CFEqual(value, element)
}
func rect(_ element: AXUIElement) -> CGRect? {
  var p = CGPoint.zero
  var s = CGSize.zero
  guard let pos = attribute(element, "AXPosition"), CFGetTypeID(pos) == AXValueGetTypeID(),
    let size = attribute(element, "AXSize"), CFGetTypeID(size) == AXValueGetTypeID(),
    AXValueGetValue(pos as! AXValue, .cgPoint, &p), AXValueGetValue(size as! AXValue, .cgSize, &s)
  else { return nil }
  return CGRect(origin: p, size: s)
}

struct Target {
  let process: NSRunningApplication
  let app: AXUIElement
  let window: AXUIElement
  var label: String { (process.localizedName ?? "App") + " — " + string(window, "AXTitle") }
  func check() throws {
    guard !process.isTerminated, !process.isHidden,
      let windows = attribute(app, "AXWindows") as? [AXUIElement],
      windows.contains(where: { CFEqual($0, window) }),
      (attribute(window, "AXMinimized") as? Bool) != true,
      (attribute(window, "AXSheets") as? [AXUIElement] ?? []).isEmpty,
      let frame = rect(window), !frame.isEmpty
    else { throw Failure.unavailable }
  }
}

// Keep the full value fingerprint local. A change after the displayed prefix also invalidates a ref.
func fingerprint(_ node: AXUIElement) -> SHA256.Digest? {
  guard let text = attribute(node, "AXValue") as? String else { return nil }
  return SHA256.hash(data: Data(text.utf8))
}
func describe(_ node: AXUIElement) -> Object? {
  let role = string(node, "AXRole")
  if role.isEmpty || string(node, "AXSubrole") == "AXSecureTextField" || role == "AXSecureTextField"
  {
    return nil
  }
  var row: Object = ["role": role]
  for (key, name) in [
    ("AXExpanded", "expanded"), ("AXSelected", "selected"), ("AXModal", "modal"),
    ("AXHidden", "hidden"),
  ] {
    if let flag = attribute(node, key) as? Bool { row[name] = flag }
  }
  let sub = string(node, "AXSubrole")
  if !sub.isEmpty { row["subrole"] = sub }
  if role == "AXHelpTag" || sub == "AXToolTip"
    || string(node, "AXRoleDescription").lowercased() == "tooltip"
  {
    row["hintOnly"] = true
  }
  if isSortable(node) { row["sortable"] = true }
  for (attr, key) in [
    ("AXTitle", "title"), ("AXDescription", "label"), ("AXValue", "value"),
    ("AXPlaceholderValue", "placeholder"),
  ] {
    let value = string(node, attr)
    if !value.isEmpty { row[key] = value }
  }
  if let number = attribute(node, "AXValue") as? NSNumber { row["value"] = number }
  if let text = attribute(node, "AXValue") as? String, text.prefix(241).count > 240 {
    row["moreText"] = true
  }
  if attribute(node, "AXEnabled") as? Bool == false {
    row["disabled"] = true
    return row
  }
  var actions: CFArray?
  AXUIElementCopyActionNames(node, &actions)
  let names = actions as? [String] ?? []
  if names.contains("AXPress") { row["click"] = true }
  let supported = names.filter {
    ["AXIncrement", "AXDecrement", "AXShowMenu", "AXPick"].contains($0)
  }
  if !supported.isEmpty { row["actions"] = supported.sorted() }
  var focusable: DarwinBoolean = false
  if AXUIElementIsAttributeSettable(node, "AXFocused" as CFString, &focusable) == .success
    && focusable.boolValue
  {
    row["focusable"] = true
  }
  var settable: DarwinBoolean = false
  if AXUIElementIsAttributeSettable(node, "AXValue" as CFString, &settable) == .success
    && settable.boolValue
  {
    if ["AXTextArea", "AXTextField", "AXComboBox"].contains(role) { row["fill"] = true }
    if role == "AXScrollBar" { row["scroll"] = string(node, "AXOrientation") }
  }
  if attribute(node, "AXFocused") as? Bool == true { row["focused"] = true }
  return row
}

final class Session {
  let target: Target
  let control: Bool
  var visual: WindowImage?
  var visualTargets: [PixelTarget] = []
  var lastRows: [Object] = []
  var stateRows: [Object] = []
  var lastFrontmost = false
  var paused = false
  var activeRun: String?
  #if FIXTURE
    var fixtureDelivery: ((CGEvent) -> Void)?
  #endif
  func requireEventAccess() throws {
    #if FIXTURE
      if fixtureDelivery != nil && target.process.processIdentifier == getpid() { return }
    #endif
    guard CGPreflightPostEventAccess() else { throw Failure.denied }
  }
  func post(_ event: CGEvent) {
    #if FIXTURE
      if let fixtureDelivery, target.process.processIdentifier == getpid() {
        fixtureDelivery(event)
        return
      }
    #endif
    event.postToPid(target.process.processIdentifier)
  }
  var focus: AXUIElement?
  var observedTitle: String?
  var observedValue: SHA256.Digest?
  var webButtons = Set<Int>()
  var webEditors = Set<Int>()
  var refs: [(AXUIElement, Object, SHA256.Digest?)] = []
  init(_ target: Target, _ control: Bool) {
    self.target = target
    self.control = control
  }
  func snapshot(_ query: String? = nil) throws -> Object {
    refs.removeAll()
    webButtons.removeAll()
    webEditors.removeAll()
    rememberFocus()
    var rows: [Object] = []
    var visited = 0
    var truncated = false
    var exhausted = false
    var seen = Set<AXUIElement>()
    stateRows = []
    let deadline = Date(timeIntervalSinceNow: 6)
    var remaining = 36000
    func visit(
      _ node: AXUIElement, _ depth: Int, _ web: Bool = false, _ parent: Int? = nil,
      _ hint: Bool = false
    ) {
      // Skip just the deep branch. Chromium may embed an entire SVG tree
      // before a sibling button. One deep node must not abort the window.
      if depth > 40 {
        truncated = true
        return
      }
      guard seen.insert(node).inserted else { return }
      if visited >= (query == nil ? 500 : 1500)
        || Date() > deadline
      {
        truncated = true
        exhausted = true
        return
      }
      visited += 1
      guard let row = describe(node), row["hidden"] as? Bool != true else { return }
      let advisory = hint || row["hintOnly"] != nil
      if !advisory && stateRows.count < 500 { stateRows.append(row) }
      var container = parent
      let matches =
        query.map { term in
          ["title", "role", "label", "value", "placeholder"].contains { key in
            (row[key] as? String)?.localizedCaseInsensitiveContains(term) == true
          }
        } ?? true
      let important =
        row["focused"] != nil || row["modal"] as? Bool == true
        || ["AXMenu", "AXMenuItem", "AXList", "AXDialog"].contains(row["role"] as? String ?? "")
      let plainContainer =
        row["role"] as? String == "AXGroup" && row["title"] == nil && row["label"] == nil
        && row["value"] == nil && row["click"] == nil && !important
      if row.count > 1 && matches && !plainContainer && !advisory {
        if rows.count >= (important || query != nil ? 120 : 110) {
          truncated = true
        } else {
          remaining -= (try? JSONSerialization.data(withJSONObject: row).count) ?? 36000
          if remaining < 0 {
            truncated = true
          } else {
            refs.append((node, row, fingerprint(node)))
            if web, row["role"] as? String == "AXButton", row["click"] != nil {
              webButtons.insert(refs.count)
            }
            if web, row["role"] as? String == "AXTextArea", row["fill"] != nil {
              webEditors.insert(refs.count)
            }
            var item = row
            item["ref"] = refs.count
            if let parent { item["parent"] = parent }

            rows.append(item)
            container = refs.count
          }
        }
      }
      var children: CFArray?
      if AXUIElementCopyAttributeValues(
        node, "AXChildren" as CFString, 0, query == nil ? 501 : 1501, &children)
        == .success
      {
        for child in children as? [AXUIElement] ?? [] {
          if exhausted { break }
          visit(child, depth + 1, web || row["role"] as? String == "AXWebArea", container, advisory)
        }
      }
    }
    visit(target.window, 0)
    try target.check()
    let frontmost =
      target.process.isActive
      && equal(attribute(target.app, "AXFocusedWindow"), target.window)
    var result: Object = [
      "window": target.label, "frontmost": frontmost, "elements": rows, "truncated": truncated,
    ]
    result["modal"] = stateRows.contains { $0["modal"] as? Bool == true }
    result["menuOpen"] = stateRows.contains { row in
      row["hintOnly"] == nil
        && (row["role"] as? String == "AXMenu"
          || (row["role"] as? String == "AXPopUpButton" && row["expanded"] as? Bool == true))
    }
    result["menuOpen"] =
      (result["menuOpen"] as? Bool == true)
      || (stateRows.contains { $0["role"] as? String == "AXList" }
        && stateRows.contains {
          $0["subrole"] as? String == "AXSearchField" && $0["focused"] != nil
        })
    lastRows = rows
    lastFrontmost = frontmost
    if let focus, let current = describe(focus) {
      result["focus"] = current.filter {
        ["role", "title", "label", "disabled", "sortable", "expanded", "subrole"].contains($0.key)
      }
    }
    if control {
      if !frontmost {
        result["hint"] = "Use computer_focus and inspect again before input."
      } else if truncated {
        result["hint"] =
          "Partial controls. Use computer_find for a specific label. Only click refs with click:true. For window keys use computer_key without a ref."
      } else if query != nil && !rows.contains(where: { $0["click"] != nil || $0["fill"] != nil }) {
        result["hint"] =
          "No clickable or editable result. Search for AXButton or AXTextField. Use computer_key without a ref for Tab or PageDown. If controls are missing use computer_view when available."
      }
    }
    return result
  }
  func perform(_ tool: String, _ args: Object) throws -> Object {
    try target.check()
    if tool == "computer_find" {
      guard let text = args["text"] as? String, !text.isEmpty, text.count <= 160 else {
        throw Failure.unsupported
      }
      visual = nil
      return try snapshot(text)
    }
    if tool == "computer_snapshot" || tool == "computer_wait" {
      visual = nil
      if tool == "computer_wait" {
        guard let text = args["text"] as? String, !text.isEmpty, text.count <= 160 else {
          throw Failure.unsupported
        }
        let deadline = Date(timeIntervalSinceNow: 4)
        repeat {
          let result = try snapshot()
          if let rows = result["elements"] as? [Object],
            rows.contains(where: { row in
              guard row["hintOnly"] == nil else { return false }
              return ["title", "label", "value"].contains(where: {
                (row[$0] as? String)?.localizedCaseInsensitiveContains(text) == true
              })
            })
          {
            return result.merging(["matched": true]) { a, _ in a }
          }
          if Date() >= deadline { return result.merging(["matched": false]) { a, _ in a } }
          RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.25))
        } while true
      }
      return try snapshot()
    }
    if tool == "computer_screenshot" || tool == "computer_view" {
      refs.removeAll()
      rememberFocus()
      let frame = try capture(target)
      visual = frame
      #if FIXTURE
        var view = try frame.result(ocrTimeout: 60)
      #else
        var view = try frame.result()
      #endif
      try addPointerTargets(&view, frame)
      return view
    }
    defer {
      refs.removeAll()
      visual = nil
      focus = nil
      observedTitle = nil
    }
    if control && tool == "computer_focus" {
      try target.raise()
      return ["active": true]
    }
    if control && ["computer_pointer", "computer_drag", "computer_wheel"].contains(tool) {
      try pointer(tool, args)
      return ["dispatched": true]
    }
    if control && (tool == "computer_type" || tool == "computer_key") {
      try keyboard(tool, args)
      return ["dispatched": true]
    }
    guard control || tool == "computer_read", let ref = args["ref"] as? Int, ref > 0,
      ref <= refs.count
    else { throw Failure.stale }
    let (node, before, knownValue) = refs[ref - 1]
    if tool != "computer_read", control, !target.process.isActive,
      NSWorkspace.shared.frontmostApplication?.processIdentifier == getppid()
    {
      try target.resumeAfterApproval()
    }
    guard equal(attribute(node, "AXWindow"), target.window),
      let row = describe(node), NSDictionary(dictionary: before).isEqual(to: row),
      knownValue == fingerprint(node)
    else { throw Failure.stale }
    if tool == "computer_read" {
      guard let text = attribute(node, "AXValue") as? String,
        let offset = args["offset"] as? Int, offset >= 0, offset <= 1_000_000,
        let start = text.index(text.startIndex, offsetBy: offset, limitedBy: text.endIndex)
      else { throw Failure.unsupported }
      let page = text[start...].prefix(4000)
      var output: Object = ["text": String(page)]
      if page.endIndex != text.endIndex { output["nextOffset"] = offset + page.count }
      return output
    }
    guard row["disabled"] == nil else { throw Failure.unsupported }
    let status: AXError
    switch tool {
    case "computer_focus_element" where row["focusable"] != nil:
      status = AXUIElementSetAttributeValue(node, "AXFocused" as CFString, kCFBooleanTrue)
    case "computer_action":
      guard let name = args["action"] as? String,
        (row["actions"] as? [String])?.contains(name) == true
      else { throw Failure.unsupported }
      status = AXUIElementPerformAction(node, name as CFString)
    case "computer_click" where row["click"] != nil:
      if row["sortable"] != nil || row["role"] as? String == "AXPopUpButton" {
        try target.resumeAfterApproval()
        try clickSortable(node, before, knownValue)
        return ["dispatched": true, "method": "accessibilityPress"]
      }
      if webButtons.contains(ref), row["focusable"] != nil {
        try activateWebButton(node, before, knownValue)
        return [
          "dispatched": true, "method": "focusedButton",
          "verify":
            "Check the new heading or content with computer_snapshot. A dispatched click does not prove a change. Do not retry on uncertain state.",
        ]
      }
      status = AXUIElementPerformAction(node, "AXPress" as CFString)
    case "computer_fill" where row["fill"] != nil:
      guard let text = args["text"] as? String, text.utf16.count <= 4000 else {
        throw Failure.unsupported
      }
      // Some Chromium editors accept AXValue but silently discard it. Pick
      // the keyboard path before dispatch only for a proven empty editor.
      if webEditors.contains(ref), let focus, CFEqual(focus, node),
        canTypeIntoEmptyEditor(attribute(node, "AXValue") as? String, text)
      {
        try keyboard("computer_type", ["text": text])
        return ["dispatched": true, "method": "focusedEditor"]
      }
      status = AXUIElementSetAttributeValue(node, "AXValue" as CFString, text as CFString)
    case "computer_scroll":
      guard let axis = row["scroll"] as? String, let d = args["direction"] as? String,
        (axis == "AXVerticalOrientation" ? ["up", "down"] : ["left", "right"]).contains(d),
        let value = row["value"] as? Double
      else { throw Failure.unsupported }
      let next = min(1, max(0, value + (["up", "left"].contains(d) ? -0.15 : 0.15)))
      status = AXUIElementSetAttributeValue(node, "AXValue" as CFString, NSNumber(value: next))
    case "computer_press" where row["focused"] != nil:
      let keys: [String: CGKeyCode] = [
        "Enter": 36, "Escape": 53, "Tab": 48, "Shift+Tab": 48, "Space": 49, "ArrowLeft": 123,
        "ArrowRight": 124, "ArrowUp": 126, "ArrowDown": 125, "PageUp": 116, "PageDown": 121,
        "Backspace": 51,
      ]
      guard let key = args["key"] as? String, let code = keys[key],
        !startsSort(node, key),
        let down = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: true),
        let up = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: false)
      else { throw Failure.unsupported }
      try target.resumeAfterApproval()
      guard equal(attribute(target.app, "AXFocusedWindow"), target.window),
        equal(attribute(target.app, "AXFocusedUIElement"), node), knownValue == fingerprint(node)
      else { throw Failure.stale }
      down.flags = key == "Shift+Tab" ? .maskShift : []
      up.flags = down.flags

      try requireEventAccess()
      post(down)
      post(up)
      status = .success
    default: throw Failure.unsupported
    }
    guard status == .success else { throw Failure.unknown }
    return ["dispatched": true, "verify": "Read computer_snapshot again before reporting success."]
  }
}
func send(_ object: Object) {
  guard let data = try? JSONSerialization.data(withJSONObject: object) else { exit(1) }
  FileHandle.standardOutput.write(data + Data([10]))
}

#if !FIXTURE
  guard AXIsProcessTrusted() else {
    send(["error": Failure.denied.rawValue])
    exit(0)
  }
  let onDemand = CommandLine.arguments.dropFirst().first == "--on-demand"
  guard
    let session = onDemand
      ? DesktopSession([], true, false)
      : choose(CommandLine.arguments.last == "ru", entries: candidates())
  else {
    send(["cancelled": true])
    exit(0)
  }
  if !onDemand && NSApplication.shared.isActive { NSApp.deactivate() }
  send(session.state())
  runRequests(session)
#endif

// Keep AppKit responsive while the user is composing a message. Read the
// pipe off the main thread, but run one AX operation at a time on the UI
// thread. A run-loop block (rather than main.sync) lets screen capture and
// app-launch callbacks use the main dispatch queue during nested run loops.
func runRequests(_ session: Requests) {
  DispatchQueue.global(qos: .userInitiated).async {
    while let line = readLine() {
      let finished = DispatchSemaphore(value: 0)
      RunLoop.main.perform(inModes: [.default]) {
        defer { finished.signal() }
        do {
          guard let input = try JSONSerialization.jsonObject(with: Data(line.utf8)) as? Object,
            let tool = input["tool"] as? String, let args = input["args"] as? Object
          else { throw Failure.unsupported }
          send(try session.perform(tool, args))
        } catch { send(["error": (error as? Failure ?? .unknown).rawValue]) }
      }
      CFRunLoopWakeUp(CFRunLoopGetMain())
      finished.wait()
    }
    exit(0)
  }
  NSApplication.shared.run()
}
