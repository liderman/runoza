import AppKit
import CryptoKit

func canTypeIntoEmptyEditor(_ current: String?, _ replacement: String) -> Bool {
  (current == "" || current == "\n") && !replacement.isEmpty && replacement.utf16.count <= 1000
    && !replacement.unicodeScalars.contains(where: CharacterSet.controlCharacters.contains)
}

func isSortable(_ node: AXUIElement) -> Bool {
  let description = string(node, "AXRoleDescription").lowercased()
  return ["sortable", "draggable", "перетаскиваем", "сортируем"].contains {
    description.contains($0)
  }
}

func startsSort(_ node: AXUIElement, _ key: String) -> Bool {
  ["Space", "Enter", "Shift+Enter"].contains(key) && isSortable(node)
}

extension Target {
  // Returning to Runóza to approve an action must not redirect input there.
  // Never steal focus back from a third app or a different window of the target.
  func resumeAfterApproval() throws {
    if !process.isActive, NSWorkspace.shared.frontmostApplication?.processIdentifier == getppid(),
      focusedSurface
    {
      try raise()
      // Check the restored window again once Chromium has processed activation.
      RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.12))
      try requireFocus()
    }
    if !process.isActive { throw Failure.focusRequired }
    try requireFocus()
  }
  func requireFocus() throws {
    try checkSurface()
    guard process.isActive, focusedSurface else {
      throw Failure.stale
    }
  }

  func raise() throws {
    try checkSurface()
    if !process.isActive {
      _ = process.activate(options: [])
      _ = AXUIElementSetAttributeValue(app, "AXFrontmost" as CFString, kCFBooleanTrue)
    }
    _ = AXUIElementPerformAction(window, "AXRaise" as CFString)
    let deadline = Date(timeIntervalSinceNow: 1)
    while Date() < deadline {
      if (try? requireFocus()) != nil { return }
      RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.03))
    }
    throw Failure.focusRequired
  }
  func hit(_ point: CGPoint, in frame: WindowImage) throws {
    guard rect(surface) == frame.frame, frame.frame.contains(point),
      let list = CGWindowListCopyWindowInfo(
        [.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [Object]
    else { throw Failure.stale }
    for entry in list {
      guard let bounds = entry[kCGWindowBounds as String] as? Object,
        let area = CGRect(dictionaryRepresentation: bounds as CFDictionary),
        area.contains(point), (entry[kCGWindowAlpha as String] as? Double ?? 1) > 0
      else { continue }
      guard entry[kCGWindowNumber as String] as? CGWindowID == frame.windowID,
        entry[kCGWindowOwnerPID as String] as? pid_t == process.processIdentifier
      else { throw Failure.stale }
      return
    }
    throw Failure.stale
  }
}

private let keyCodes: [String: CGKeyCode] = [
  "Enter": 36, "Escape": 53, "Tab": 48, "Space": 49, "ArrowLeft": 123, "ArrowRight": 124,
  "ArrowUp": 126, "ArrowDown": 125, "PageUp": 116, "PageDown": 121, "Backspace": 51,
  "Home": 115, "End": 119, "Delete": 117, "a": 0, "f": 3, "g": 5, "z": 6, "s": 1, "n": 45,
  "b": 11, "i": 34, "u": 32, "+": 24, "-": 27, "0": 29,
]
private let shortcuts: Set<String> = [
  "Meta+a", "Meta+f", "Meta+g", "Meta+Shift+g", "Meta+z", "Meta+Shift+z", "Meta+s", "Meta+n",
  "Meta+b", "Meta+i", "Meta+u", "Meta++", "Meta+-", "Meta+0", "Shift+Tab", "Shift+Enter",
  "Meta+ArrowLeft", "Meta+ArrowRight", "Meta+ArrowUp", "Meta+ArrowDown",
  "Shift+ArrowLeft", "Shift+ArrowRight", "Shift+ArrowUp", "Shift+ArrowDown",
  "Alt+ArrowLeft", "Alt+ArrowRight", "Meta+Shift+ArrowLeft", "Meta+Shift+ArrowRight",
]

extension Session {
  // Space and Return start a drag in sortable web lists. Hit test before invoking the accessible action. No screen pixels or
  // global mouse events are needed to resolve a semantic control.
  func clickSortable(_ node: AXUIElement, _ before: Object, _ value: SHA256.Digest?) throws {
    try target.resumeAfterApproval()
    try requireEventAccess()
    guard let bounds = rect(node), !bounds.isEmpty, let frame = rect(target.surface),
      attribute(node, "AXHidden") as? Bool != true
    else { throw Failure.stale }
    let point = CGPoint(x: bounds.midX, y: bounds.midY)
    guard frame.contains(point) else { throw Failure.stale }
    func hitWindow() throws -> CGWindowID {
      try target.requireFocus()
      guard
        let list = CGWindowListCopyWindowInfo(
          [.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [Object],
        let entry = list.first(where: { entry in
          guard let data = entry[kCGWindowBounds as String] as? Object,
            let area = CGRect(dictionaryRepresentation: data as CFDictionary)
          else { return false }
          return area.contains(point) && (entry[kCGWindowAlpha as String] as? Double ?? 1) > 0
        }), let id = entry[kCGWindowNumber as String] as? CGWindowID,
        entry[kCGWindowOwnerPID as String] as? pid_t == target.process.processIdentifier,
        let data = entry[kCGWindowBounds as String] as? Object,
        CGRect(dictionaryRepresentation: data as CFDictionary) == frame,
        rect(target.surface) == frame, rect(node) == bounds,
        observedTitle == string(target.window, "AXTitle"),
        target.contains(node),
        let row = describeObserved(node), NSDictionary(dictionary: before).isEqual(to: row),
        fingerprint(node) == value
      else { throw Failure.stale }
      var element: AXUIElement?
      guard
        AXUIElementCopyElementAtPosition(target.app, Float(point.x), Float(point.y), &element)
          == .success
      else { throw Failure.stale }
      // A label/icon inside the original control is fine. Never activate
      // an overlapping different button, menu, sheet, or window.
      for _ in 0..<6 {
        guard let hit = element else { throw Failure.stale }
        if CFEqual(hit, node) { return id }
        guard ["AXStaticText", "AXImage", "AXGroup"].contains(string(hit, "AXRole")),
          describe(hit)?["click"] == nil,
          let parent = attribute(hit, "AXParent"), CFGetTypeID(parent) == AXUIElementGetTypeID()
        else { throw Failure.stale }
        element = (parent as! AXUIElement)
      }
      throw Failure.stale
    }
    _ = try hitWindow()
    // AXPress invokes Chromium's accessibility action without a synthetic drag.
    // Once attempted it must never fall through to a second delivery method.
    guard AXUIElementPerformAction(node, "AXPress" as CFString) == .success else {
      throw Failure.unknown
    }

  }

  // Some Chromium controls acknowledge AXPress without activating their
  // DOM button. Choose the delivery method before dispatch, never replay a
  // click. Space is sent to the shared PID only after proving focus on the
  // exact same button (not a text field or another app's current focus).
  func activateWebButton(_ node: AXUIElement, _ before: Object, _ value: SHA256.Digest?) throws {
    try target.resumeAfterApproval()
    try requireEventAccess()
    guard before["role"] as? String == "AXButton", before["focusable"] != nil,
      before["click"] != nil, before["disabled"] == nil
    else { throw Failure.unsupported }
    // A submit button can remain identical while the user changes its draft
    // during review. Check the original editor even after focus moves to the button.
    let editor = focus.flatMap { element in
      webEditors.contains(where: { CFEqual(refs[$0 - 1].0, element) }) ? element : nil
    }
    func verify(_ focused: Bool) throws {
      try target.requireFocus()
      if let editor {
        guard equal(attribute(editor, "AXWindow"), target.window),
          fingerprint(editor) == observedValue,
          focused || equal(attribute(target.app, "AXFocusedUIElement"), editor)
        else { throw Failure.stale }
      }
      guard observedTitle == string(target.window, "AXTitle"),
        target.contains(node),
        var fresh = describe(node), value == fingerprint(node)
      else { throw Failure.stale }
      var expected = before
      expected.removeValue(forKey: "focused")
      fresh.removeValue(forKey: "focused")
      guard NSDictionary(dictionary: expected).isEqual(to: fresh) else { throw Failure.stale }
      if focused {
        guard equal(attribute(target.app, "AXFocusedUIElement"), node),
          attribute(node, "AXFocused") as? Bool == true,
          let frame = rect(target.surface), let bounds = rect(node), !bounds.isEmpty,
          frame.intersects(bounds), attribute(node, "AXHidden") as? Bool != true
        else { throw Failure.stale }
        // Keyboard delivery follows the verified focused element, independent
        // of a tooltip or pointer overlay. Pointer events still require hit().
      }
    }
    try verify(false)
    if !equal(attribute(target.app, "AXFocusedUIElement"), node) {
      guard AXUIElementSetAttributeValue(node, "AXFocused" as CFString, kCFBooleanTrue) == .success
      else { throw Failure.unsupported }
      let deadline = Date(timeIntervalSinceNow: 0.65)
      repeat {
        RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.03))
        if equal(attribute(target.app, "AXFocusedUIElement"), node) { break }
      } while Date() < deadline
    }
    try verify(true)
    rememberFocus()
    guard let focus, CFEqual(focus, node), observedValue == value else { throw Failure.stale }
    try keyboard("computer_key", ["key": "Space"])
    RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.12))
  }
  func rememberFocus() {
    observedTitle = string(target.window, "AXTitle")
    focus = nil
    observedValue = nil
    if let current = attribute(target.app, "AXFocusedUIElement"),
      CFGetTypeID(current) == AXUIElementGetTypeID()
    {
      let node = current as! AXUIElement
      guard target.contains(node), string(node, "AXSubrole") != "AXSecureTextField",
        string(node, "AXRole") != "AXSecureTextField"
      else { return }
      focus = node
      observedValue = fingerprint(node)
    }
  }
  func confirmFocus() throws {
    try target.requireFocus()
    guard let focus, observedTitle == string(target.window, "AXTitle"),
      equal(attribute(target.app, "AXFocusedUIElement"), focus),
      target.contains(focus),
      string(focus, "AXSubrole") != "AXSecureTextField",
      string(focus, "AXRole") != "AXSecureTextField"
    else { throw Failure.stale }
  }
  func keyboard(_ tool: String, _ args: Object) throws {
    try target.resumeAfterApproval()
    try confirmFocus()
    guard let focus, observedValue == fingerprint(focus) else { throw Failure.stale }
    let key = args["key"] as? String
    let pathKey = target.pathEntry
    if pathKey {
      guard tool == "computer_key", key == "Enter" || key == "Escape",
        string(focus, "AXIdentifier") == "PathTextField"
      else { throw Failure.unsupported }
    }
    try requireEventAccess()
    func press(_ code: CGKeyCode, flags: CGEventFlags = [], units: [UniChar] = []) throws {
      guard let down = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: true),
        let up = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: false)
      else { throw Failure.unsupported }
      down.flags = flags
      up.flags = flags
      if !units.isEmpty {
        down.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
      }
      if pathKey || (target.panel != nil && key == "Meta+Shift+g") {
        let pid = try target.pathService(for: focus)
        guard observedValue == fingerprint(focus) else { throw Failure.stale }
        down.postToPid(pid)
        up.postToPid(pid)
      } else {
        post(down)
        post(up)
      }
    }
    if tool == "computer_type" {
      guard let text = args["text"] as? String, !text.isEmpty, text.utf16.count <= 1000,
        !text.unicodeScalars.contains(where: CharacterSet.controlCharacters.contains)
      else { throw Failure.unsupported }
      var sent = false
      for character in text {
        let units = Array(String(character).utf16)
        do {
          guard units.count <= 20 else { throw Failure.unsupported }
          try confirmFocus()
          try press(0, units: units)
          sent = true
          Thread.sleep(forTimeInterval: 0.004)
        } catch {
          if sent { throw Failure.unknown }
          throw error
        }
      }
    } else {
      guard let key,
        !startsSort(focus, key),
        shortcuts.contains(key) || (key.count > 1 && keyCodes[key] != nil),
        let code = keyCodes[key == "Meta++" ? "+" : String(key.split(separator: "+").last ?? "")]
      else { throw Failure.unsupported }
      var flags: CGEventFlags = []
      if key.contains("Meta+") { flags.insert(.maskCommand) }
      if key.contains("Shift+") || key == "Meta++" { flags.insert(.maskShift) }
      if key.contains("Alt+") { flags.insert(.maskAlternate) }
      try press(code, flags: flags)
    }
  }

  func pointer(_ tool: String, _ args: Object) throws {
    guard let visual, observedTitle == string(target.window, "AXTitle") else { throw Failure.stale }
    try target.resumeAfterApproval()
    let start = try visual.point(args)
    let end = tool == "computer_drag" ? try visual.point(args, "toX", "toY") : start
    let current = try capture(target)
    guard visual.matches(current, near: start), visual.matches(current, near: end) else {
      throw Failure.stale
    }
    try target.requireFocus()
    try target.hit(start, in: current)
    try validatePixelTarget(start, args)
    try target.hit(end, in: current)
    try requireEventAccess()
    func sendPoint(_ event: CGEvent) {
      event.setIntegerValueField(.mouseEventWindowUnderMousePointer, value: Int64(current.windowID))
      event.setIntegerValueField(
        .mouseEventWindowUnderMousePointerThatCanHandleThisEvent, value: Int64(current.windowID))
      post(event)
    }
    if tool == "computer_wheel" {
      guard let direction = args["direction"] as? String, let n = args["pixels"] as? Int,
        (1...1600).contains(n),
        ["up", "down", "left", "right"].contains(direction)
      else { throw Failure.unsupported }
      let delta = Int32(n * (["down", "right"].contains(direction) ? -1 : 1))
      let vertical = ["up", "down"].contains(direction)
      guard
        let event = CGEvent(
          scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 2,
          wheel1: vertical ? delta : 0, wheel2: vertical ? 0 : delta, wheel3: 0)
      else { throw Failure.unsupported }
      event.location = start
      sendPoint(event)
      return
    }
    let kind = tool == "computer_drag" ? "drag" : args["action"] as? String
    guard let kind, ["click", "right", "double", "move", "drag"].contains(kind) else {
      throw Failure.unsupported
    }
    let right = kind == "right"
    func mouse(_ type: CGEventType, _ point: CGPoint, _ count: Int64 = 1) throws {
      guard
        let event = CGEvent(
          mouseEventSource: nil, mouseType: type, mouseCursorPosition: point,
          mouseButton: right ? .right : .left)
      else { throw Failure.unknown }
      event.flags = []
      event.setIntegerValueField(.mouseEventClickState, value: count)
      sendPoint(event)
    }
    try mouse(.mouseMoved, start)
    if kind == "move" { return }
    for count: Int64 in 1...(kind == "double" ? 2 : 1) {
      try target.requireFocus()
      try target.hit(start, in: current)
      try validatePixelTarget(start, args)
      try mouse(right ? .rightMouseDown : .leftMouseDown, start, count)
      var point = start
      defer { try? mouse(right ? .rightMouseUp : .leftMouseUp, point, count) }
      if kind == "drag" {
        for step in 1...20 {
          let t = CGFloat(step) / 20
          let next = CGPoint(x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t)
          guard (try? target.requireFocus()) != nil, (try? target.hit(next, in: current)) != nil
          else { throw Failure.unknown }
          try mouse(.leftMouseDragged, next)
          point = next
          Thread.sleep(forTimeInterval: 0.012)
        }
      }
    }
  }
}
