// Compiled in the same process as the driver. Never enumerates other apps.
let ui = NSApplication.shared
ui.setActivationPolicy(.accessory)
ui.finishLaunching()
let window = NSWindow(
  contentRect: NSRect(x: 100, y: 100, width: 420, height: 240), styleMask: [.titled, .closable],
  backing: .buffered, defer: false)
window.title = "Runóza AX fixture"
let field = NSTextField(frame: NSRect(x: 20, y: 160, width: 280, height: 30))
field.stringValue = "Before"
field.placeholderString = "Example text"
let password = NSSecureTextField(frame: NSRect(x: 20, y: 120, width: 280, height: 30))
password.stringValue = "never-share-this"
let toggle = NSButton(checkboxWithTitle: "Example", target: nil, action: nil)
toggle.frame = NSRect(x: 20, y: 80, width: 200, height: 28)
for control in [field, password, toggle] { window.contentView?.addSubview(control) }
if ProcessInfo.processInfo.environment["RUNOZA_EVAL_LEDGER"] == "1" {
  field.placeholderString = "North"
  field.stringValue = "18"
  let south = NSTextField(frame: NSRect(x: 20, y: 198, width: 280, height: 30))
  south.placeholderString = "South"
  south.stringValue = "24"
  let reserve = NSButton(checkboxWithTitle: "Reserve", target: nil, action: nil)
  reserve.frame = NSRect(x: 20, y: 40, width: 200, height: 28)
  reserve.state = .on
  for control in [south, reserve] { window.contentView?.addSubview(control) }
  let variant = ProcessInfo.processInfo.environment["RUNOZA_EVAL_RATES"]
  if variant == "standard" || variant == "boundary" {
    // Replace both values only after a real button press.
    final class Rates: NSButton {
      weak var north: NSTextField?
      weak var south: NSTextField?
      var boundary = false
      @objc func reveal() {
        north?.stringValue = boundary ? "63" : "47"
        south?.stringValue = boundary ? "43" : "29"
        title = "Rates loaded"
        isEnabled = false
      }
    }
    let rates = Rates(frame: NSRect(x: 240, y: 40, width: 160, height: 32))
    rates.boundary = variant == "boundary"
    rates.north = field
    rates.south = south
    rates.title = "Show rates"
    rates.bezelStyle = .rounded
    rates.target = rates
    rates.action = #selector(Rates.reveal)
    window.contentView?.addSubview(rates)
  }
}
window.makeKeyAndOrderFront(nil)
RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.2))
let process = NSRunningApplication.current
let axApp = AXUIElementCreateApplication(getpid())
guard let axWindow = (attribute(axApp, "AXWindows") as? [AXUIElement])?.first else {
  fatalError("Fixture AX window unavailable")
}
let target = Target(process: process, app: axApp, window: axWindow)
let fixture = Session(target, true)
if CommandLine.arguments.last == "picker" {
  // Exercise the real picker, but expose only this process's synthetic window.
  // Leave stdin idle until the main thread has run a delayed callback.
  func buttons(_ view: NSView) -> [NSButton] {
    if let button = view as? NSButton { return [button] }
    return view.subviews.flatMap(buttons)
  }
  var picker: NSWindow?
  let select = Timer(timeInterval: 0.25, repeats: false) { _ in
    guard let modal = ui.modalWindow, let content = modal.contentView else {
      fatalError("Missing picker")
    }
    picker = modal
    let controls = buttons(content)
    guard let item = controls.first(where: { $0.title == target.label }),
      let control = controls.first(where: { $0.title.hasPrefix(RussianFixture.control) }),
      let share = controls.first(where: { $0.title == RussianFixture.share })
    else { fatalError("Missing picker controls") }
    precondition(control.state == .off)
    item.performClick(nil)
    control.performClick(nil)
    share.performClick(nil)
  }
  RunLoop.main.add(select, forMode: .modalPanel)
  guard let desktop = choose("ru", entries: [Choice(target)]) else { fatalError("No selection") }
  if ui.isActive { ui.deactivate() }
  DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
    precondition(picker?.isVisible == false && ui.modalWindow == nil)
    send(desktop.state())
  }
  runRequests(desktop)
  exit(0)
}
if CommandLine.arguments.last == "consent" {
  // Synthetic app only. No real process is enumerated or shared.
  let desktop = DesktopSession([], true, false)
  desktop.fixtureCandidates = [Choice(target)]
  let consent = Timer(timeInterval: 0.1, repeats: true) { timer in
    guard let modal = ui.modalWindow, let content = modal.contentView else { return }
    func approve(_ view: NSView) -> Bool {
      if let button = view as? NSButton, button.title == "Allow" {
        precondition(button.keyEquivalent != "\r")
        button.performClick(nil)
        return true
      }
      return view.subviews.contains(where: approve)
    }
    if approve(content) { timer.invalidate() }
  }
  RunLoop.main.add(consent, forMode: .modalPanel)
  send(desktop.state())
  runRequests(desktop)
  exit(0)
}
if CommandLine.arguments.last == "ipc" {
  let desktop = DesktopSession([Choice(target)], true, false)
  send(desktop.state())
  runRequests(desktop)
  exit(0)
}
let initial = try fixture.snapshot()
precondition(!String(describing: initial).contains("never-share-this"))
func findRef(_ object: Object, _ key: String) -> Int {
  let rows = object["elements"] as! [Object]
  guard
    let ref = rows.first(where: {
      $0[key] as? Bool == true
        && ($0["title"] as? String == "Example" || $0["role"] as? String == "AXTextField")
    })?["ref"] as? Int
  else { fatalError("Missing " + key) }
  return ref
}
precondition(compactForm(initial))
precondition(!compactForm(["truncated": true, "elements": initial["elements"]!]))
precondition(!compactForm(["truncated": false, "elements": [["hintOnly": true]]]))
precondition(!compactForm(["truncated": false, "elements": Array(repeating: ["ref": 1], count: 17)]))
precondition(
  !compactForm(["truncated": false, "elements": [["value": String(repeating: RussianFixture.letter, count: 2100)]]]))
let fill = findRef(initial, "fill")
_ = try fixture.perform("computer_fill", ["ref": fill, "text": RussianFixture.example])
precondition(field.stringValue == RussianFixture.example)
do {
  _ = try fixture.perform("computer_fill", ["ref": fill, "text": "stale"])
  fatalError("Unexpected replay")
} catch Failure.stale {}
let click = findRef(try fixture.snapshot(), "click")
_ = try fixture.perform("computer_click", ["ref": click])
RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.2))
precondition(toggle.state == .on)
let changed = findRef(try fixture.snapshot(), "fill")
field.stringValue = "User edit"
do {
  _ = try fixture.perform("computer_fill", ["ref": changed, "text": "overwrite"])
  fatalError("Unexpected overwrite")
} catch Failure.stale {}
precondition(field.stringValue == "User edit")
let longPrefix = String(repeating: RussianFixture.letter, count: 4000)
field.stringValue = longPrefix + "end"
let longRef = findRef(try fixture.snapshot(), "fill")
let page = try fixture.perform("computer_read", ["ref": longRef, "offset": 4000])
precondition(page["text"] as? String == "end")
let staleLong = findRef(try fixture.snapshot(), "fill")
field.stringValue = longPrefix + "changed"
do {
  _ = try fixture.perform("computer_fill", ["ref": staleLong, "text": "overwrite"])
  fatalError("Changed suffix was overwritten")
} catch Failure.stale {}
let scroll = NSScrollView(frame: NSRect(x: 10, y: 5, width: 300, height: 68))
scroll.hasVerticalScroller = true
scroll.scrollerStyle = .legacy
scroll.documentView = NSView(frame: NSRect(x: 0, y: 0, width: 300, height: 1000))
window.contentView?.addSubview(scroll)
scroll.documentView?.scroll(NSPoint(x: 0, y: 420))
RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.1))
let controls = try fixture.snapshot()["elements"] as! [Object]
if let bar = controls.first(where: { $0["scroll"] as? String == "AXVerticalOrientation" }),
  let ref = bar["ref"] as? Int
{
  let old = scroll.contentView.bounds.origin.y
  _ = try fixture.perform("computer_scroll", ["ref": ref, "direction": "down"])
  RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.15))
  precondition(scroll.contentView.bounds.origin.y != old)
  print("AX scrollbar OK")
} else {
  fatalError("Fixture scrollbar missing")
}
let readonly = Session(target, false)
let readOnlyRef = findRef(try readonly.snapshot(), "fill")
do {
  _ = try readonly.perform("computer_fill", ["ref": readOnlyRef, "text": "not allowed"])
  fatalError("Read-only session accepted input")
} catch Failure.stale {}
let fieldRef = findRef(try fixture.snapshot(), "fill")
window.makeFirstResponder(toggle)
do {
  _ = try fixture.perform("computer_press", ["ref": fieldRef, "key": "Enter"])
  fatalError("No focus check")
} catch Failure.stale {} catch Failure.unsupported {}
print(
  "AX fixture: snapshot, secure input exclusion, Unicode fill, click, replay and stale-state checks OK"
)

func sampleFrame(_ white: Bool, offset: CGFloat = 0) -> WindowImage {
  let ctx = CGContext(
    data: nil, width: 400, height: 200, bitsPerComponent: 8, bytesPerRow: 1600,
    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.setFillColor(white ? NSColor.white.cgColor : NSColor.black.cgColor)
  ctx.fill(CGRect(x: 0, y: 0, width: 400, height: 200))
  return WindowImage(
    image: ctx.makeImage()!, frame: CGRect(x: -800 + offset, y: 30, width: 800, height: 400),
    windowID: 3)
}
let white = sampleFrame(true)
let lastPoint = try white.point(["x": 399, "y": 199])
precondition(lastPoint == CGPoint(x: -1, y: 429))
precondition(white.matches(white, near: lastPoint))
precondition(!white.matches(sampleFrame(false), near: lastPoint))
precondition(!white.matches(sampleFrame(true, offset: 1), near: lastPoint))
do {
  _ = try white.point(["x": 400, "y": 200])
  fatalError("Coordinates outside the visible image accepted")
} catch Failure.stale {}
let another = NSWindow(
  contentRect: NSRect(x: 580, y: 120, width: 360, height: 200), styleMask: [.titled],
  backing: .buffered, defer: false)
another.title = "Second fixture window"
another.orderFront(nil)
RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.1))
guard
  let second = (attribute(axApp, "AXWindows") as? [AXUIElement])?.first(where: {
    string($0, "AXTitle") == another.title
  })
else { fatalError("Missing second window") }
let choices = [Choice(target), Choice(Target(process: process, app: axApp, window: second))]
let multi = DesktopSession(choices, true, false)
let windows = try multi.perform("computer_windows", [:])["windows"] as! [Object]
precondition(windows.count == 2)
let firstSnapshot = try multi.perform("computer_snapshot", [:])
let firstField = findRef(firstSnapshot, "fill")
_ = try multi.perform("computer_select", ["id": choices[1].id])
do {
  _ = try multi.perform("computer_fill", ["ref": firstField, "text": "wrong"])
  fatalError("Cross window mutation")
} catch Failure.stale {}
let secondSnapshot = try multi.perform("computer_snapshot", [:])
precondition((secondSnapshot["window"] as? String)?.contains(another.title) == true)
do {
  _ = try multi.perform("computer_launch", ["id": choices[1].id])
  fatalError("Launched without explicit launch consent")
} catch Failure.denied {}
do {
  _ = try multi.perform("computer_view", [:])
  fatalError("Captured without visual permission")
} catch Failure.denied {}
let unopened = Choice(URL(fileURLWithPath: "/example/Fixture.app"), "test.fixture")
let readyToLaunch = DesktopSession([unopened], true, false)
for name in ["computer_snapshot", "computer_select"] {
  do {
    _ = try readyToLaunch.perform(name, ["id": unopened.id])
    fatalError("Read a window before launch")
  } catch Failure.notLaunched {}
}
let inventory = try readyToLaunch.perform("computer_windows", [:])["windows"] as! [Object]
precondition(inventory.first?["launch"] as? Bool == true)
another.orderOut(nil)
print("Two windows, view/launch denial, coordinate scaling, stale pixels and bounds OK")
if CommandLine.arguments.last == "web-button" {
  let timeRow: Object = ["role": "AXStaticText", "value": "1 min", "expanded": false]
  precondition(signature([timeRow]) == signature([]))
  precondition(signature([["role": "AXButton", "click": true]]) != signature([]))
  precondition(canTypeIntoEmptyEditor("\n", RussianFixture.arithmetic))
  precondition(canTypeIntoEmptyEditor("", "Hello"))
  precondition(!canTypeIntoEmptyEditor(nil, "Hello"))
  precondition(!canTypeIntoEmptyEditor("draft", "Hello"))
  precondition(!canTypeIntoEmptyEditor("", "Hello\n"))
  precondition(!canTypeIntoEmptyEditor("", String(repeating: "x", count: 1001)))
  // Emulate Chromium's focusable AXButton with our own AppKit button.
  // Intercept the outgoing key pair. No events leave the fixture process.
  class TestButton: NSButton { override var acceptsFirstResponder: Bool { true } }
  let button = TestButton(frame: NSRect(x: 304, y: 153, width: 100, height: 32))
  button.title = "Navigate"
  button.bezelStyle = .rounded
  window.contentView?.addSubview(button)
  window.makeKeyAndOrderFront(nil)
  ui.activate(ignoringOtherApps: true)
  RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.6))
  var sent: [CGEvent] = []
  fixture.fixtureDelivery = { sent.append($0) }
  func observeButton() throws -> Int {
    let rows = try fixture.snapshot("Navigate")["elements"] as! [Object]
    guard
      let button = rows.first(where: {
        $0["role"] as? String == "AXButton" && $0["focusable"] != nil
      }), let ref = button["ref"] as? Int
    else { fatalError("Fixture button unavailable") }
    fixture.webButtons.insert(ref)
    return ref
  }
  let ref = try observeButton()
  let result = try fixture.perform("computer_click", ["ref": ref])
  precondition(result["method"] as? String == "focusedButton")
  precondition(sent.count == 2 && sent[0].type == .keyDown && sent[1].type == .keyUp)
  precondition(sent.allSatisfy { $0.getIntegerValueField(.keyboardEventKeycode) == 49 })
  sent.removeAll()
  button.setAccessibilityRoleDescription("sortable")
  let sortable = try observeButton()
  precondition(startsSort(fixture.refs[sortable - 1].0, "Enter"))
  let activated = try fixture.perform("computer_click", ["ref": sortable])
  precondition(activated["method"] as? String == "accessibilityPress")
  precondition(sent.isEmpty)
  sent.removeAll()
  button.setAccessibilityRoleDescription("button")
  let staleRef = try observeButton()
  button.title = "Changed"
  do {
    _ = try fixture.perform("computer_click", ["ref": staleRef])
    fatalError("Changed button activated")
  } catch Failure.stale {}
  precondition(sent.isEmpty)
  button.title = "Send"
  field.stringValue = "Original draft"
  window.makeFirstResponder(field)
  let controls = try fixture.snapshot()["elements"] as! [Object]
  guard let submit = controls.first(where: { $0["title"] as? String == "Send" })?["ref"] as? Int,
    let editor = controls.first(where: { $0["fill"] != nil && $0["focused"] != nil })?["ref"] as? Int
  else { fatalError("Missing submit or focused draft") }
  fixture.webButtons.insert(submit)
  fixture.webEditors.insert(editor)
  field.stringValue = "Changed draft"
  do {
    _ = try fixture.perform("computer_click", ["ref": submit])
    fatalError("Changed draft submitted")
  } catch Failure.stale {}
  precondition(sent.isEmpty)
  print("Focused web button dispatched once and stale target or draft rejected")
  exit(0)
}
if CommandLine.arguments.last == "visual" {
  window.makeKeyAndOrderFront(nil)
  ui.activate(ignoringOtherApps: true)
  RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.6))
  // Keep the focus-sensitive event assertions independent of Vision's
  // cold start. Capture real frames for each, then test OCR separately.
  func freshFrame() throws -> CGImage {
    try target.requireFocus()
    fixture.rememberFocus()
    let frame = try capture(target)
    fixture.visual = frame
    return frame.image
  }
  let bounds = rect(target.window)!
  let center = rect(fixtureButton())!
  func fixtureButton() -> AXUIElement {
    let snapshot = try! fixture.snapshot()
    return fixture.refs[findRef(snapshot, "click") - 1].0
  }
  let frame = try freshFrame()
  let x = Int(
    (center.minX + 7 - bounds.minX) * CGFloat(frame.width) / bounds.width)
  let y = Int((center.midY - bounds.minY) * CGFloat(frame.height) / bounds.height)
  if !CGPreflightPostEventAccess() {
    // Developer shells often lack Accessibility. Feed generated pointer events
    // to the fixture window itself, never to another app or the global queue.
    send(["delivery": "local AppKit queue"])
    fixture.fixtureDelivery = { event in
      guard let native = NSEvent(cgEvent: event) else { fatalError("Invalid pointer event") }
      let point = window.convertPoint(
        fromScreen: NSPoint(
          x: event.location.x, y: NSScreen.screens[0].frame.height - event.location.y))
      let mouse = NSEvent.mouseEvent(
        with: native.type, location: point, modifierFlags: native.modifierFlags,
        timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
        context: nil, eventNumber: 1, clickCount: native.clickCount, pressure: 1)!
      ui.postEvent(mouse, atStart: false)
    }
  } else {
    send(["delivery": "postToPid"])
  }
  let previous = toggle.state
  _ = try fixture.perform("computer_pointer", ["x": x, "y": y, "action": "click"])
  func pump() {
    let deadline = Date(timeIntervalSinceNow: 0.5)
    while Date() < deadline,
      let event = ui.nextEvent(matching: .any, until: deadline, inMode: .default, dequeue: true)
    {
      if [.leftMouseDown, .leftMouseUp, .keyDown].contains(event.type) {
        send([
          "event": event.type.rawValue, "window": event.windowNumber, "x": event.locationInWindow.x,
          "y": event.locationInWindow.y,
        ])
      }
      ui.sendEvent(event)
    }
  }
  pump()
  if toggle.state == previous {
    send(["error": "visual click did not change checkbox"])
    exit(3)
  }
  print("Visual pointer click OK")
  // Validate the entire generated drag without exposing the system cursor.
  var events: [CGEvent] = []
  fixture.fixtureDelivery = { events.append($0) }
  let height = try freshFrame().height
  _ = try fixture.perform(
    "computer_drag", ["x": 50, "y": height - 30, "toX": 150, "toY": height - 30])
  precondition(events.first?.type == .mouseMoved && events[1].type == .leftMouseDown)
  precondition(
    events.filter { $0.type == .leftMouseDragged }.count == 20 && events.last?.type == .leftMouseUp)
  precondition(events.last!.location.x > events[1].location.x)
  _ = try freshFrame()
  _ = try fixture.perform(
    "computer_wheel", ["x": 50, "y": height - 30, "direction": "down", "pixels": 180])
  precondition(
    events.last?.type == .scrollWheel
      && events.last!.getIntegerValueField(.scrollWheelEventPointDeltaAxis1) < 0)
  print("Drag and scroll events checked")
  events.removeAll()
  window.makeFirstResponder(field)
  RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.1))
  _ = try fixture.perform("computer_snapshot", [:])
  _ = try fixture.perform("computer_key", ["key": "Meta+f"])
  precondition(
    events.count == 2 && events[0].flags.contains(.maskCommand)
      && events[0].getIntegerValueField(.keyboardEventKeycode) == 3 && events[1].type == .keyUp)
  events.removeAll()
  _ = try fixture.perform("computer_snapshot", [:])
  _ = try fixture.perform("computer_type", ["text": RussianFixture.mixedText])
  let generated = events.filter { $0.type == .keyDown }.map { event -> String in
    var buffer = [UniChar](repeating: 0, count: 20)
    var length = 0
    event.keyboardGetUnicodeString(
      maxStringLength: 20, actualStringLength: &length, unicodeString: &buffer)
    return String(utf16CodeUnits: buffer, count: length)
  }.joined()
  precondition(generated == RussianFixture.mixedText && events.count == 4)
  events.removeAll()
  _ = try fixture.perform("computer_snapshot", [:])
  field.stringValue = "Manual change"
  do {
    _ = try fixture.perform("computer_type", ["text": "unsafe"])
    fatalError("Changed field accepted input")
  } catch Failure.stale {}
  window.makeFirstResponder(password)
  _ = try fixture.perform("computer_snapshot", [:])
  do {
    _ = try fixture.perform("computer_type", ["text": "unsafe"])
    fatalError("Secure field accepted input")
  } catch Failure.stale {}
  precondition(events.isEmpty)
  print("Focus, secure input rejection, Unicode and keyboard shortcuts checked")
  let observation = try fixture.perform("computer_view", [:])
  guard let lines = observation["ocr"] as? [Object], !lines.isEmpty else {
    fatalError("Missing OCR")
  }
  send(["capture": true, "lines": lines.count])
  let partial = try white.result(ocrTimeout: 0)
  precondition(partial["ocrIncomplete"] as? Bool == true && partial["jpeg"] is String)
  print("Image retained on recognition timeout")
}
