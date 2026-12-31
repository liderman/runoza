// Local AppKit regression. This process opens only its own panels, never
// reads a user's file and never needs permission to control other apps.
let ui = NSApplication.shared
ui.setActivationPolicy(.regular)
ui.finishLaunching()
let host = NSWindow(
  contentRect: NSRect(x: 140, y: 120, width: 840, height: 520), styleMask: [.titled, .closable],
  backing: .buffered, defer: false)
host.title = "Runoza panel test"
let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
defer { try? FileManager.default.removeItem(at: folder) }

final class ShowPanel: NSButton {
  var panel: NSSavePanel!
  @objc func presentPanel() {
    panel.beginSheetModal(for: window!) { _ in }
  }
}
let button = ShowPanel(frame: NSRect(x: 20, y: 300, width: 200, height: 28))
button.title = "Open fixture panel"
button.target = button
button.action = #selector(ShowPanel.presentPanel)
host.contentView!.addSubview(button)
host.makeKeyAndOrderFront(nil)
ui.activate(ignoringOtherApps: true)
func settle() {
  let end = Date(timeIntervalSinceNow: 0.8)
  while Date() < end {
    if let event = ui.nextEvent(matching: .any, until: end, inMode: .default, dequeue: true) {
      ui.sendEvent(event)
    }
  }
}
settle()
let target = availableWindows(.current).first { string($0.window, "AXTitle") == host.title }!
let driver = DesktopSession([Choice(target)], true, false)
func step(_ tool: String, _ args: Object = [:]) throws -> Object {
  try driver.perform("computer_" + tool, args)
}
func openRef() throws -> Int {
  let state = try step("snapshot")
  precondition(state["fileDialog"] == nil && state["frontmost"] as? Bool == true)
  let rows = state["elements"] as! [Object]
  return rows.first { $0["title"] as? String == button.title }!["ref"] as! Int
}
func dismissPanel() {
  button.panel.cancel(nil)
  settle()
  // The fixture runs without NSApplication.run or a document controller.
  if ui.keyWindow == nil {
    host.makeKeyAndOrderFront(nil)
    settle()
  }
}
for kind in ["open", "save"] {
  button.panel = kind == "open" ? NSOpenPanel() : NSSavePanel()
  button.panel.directoryURL = folder
  let receipt = try step("click", ["ref": try openRef()])
  send(receipt.filter { ["fileDialog", "modal", "frontmost", "effect"].contains($0.key) })
  precondition(receipt["effect"] as? String == "changed")
  precondition(receipt["fileDialog"] as? String == kind)
  precondition(receipt["modal"] as? Bool == true && receipt["frontmost"] as? Bool == true)
  if CommandLine.arguments.contains("--capture") {
    let current = driver.session!.target
    let image = try capture(current)
    precondition(image.frame == rect(current.panel!) && image.frame != rect(current.window))
    print("Capture matched panel")
  }
  let hidden = try step("find", ["text": button.title])
  precondition((hidden["elements"] as! [Object]).isEmpty)
  let focused = try step("focus")
  precondition(focused["effect"] as? String == "focused")
  dismissPanel()
  do {
    _ = try step("key", ["key": "Enter"])
    fatalError("Panel input escaped to the parent")
  } catch Failure.stale {}
  let stale = try openRef()
  button.panel = kind == "open" ? NSOpenPanel() : NSSavePanel()
  button.panel.directoryURL = folder
  button.presentPanel()
  settle()
  do {
    _ = try step("click", ["ref": stale])
    fatalError("Activated a button underneath a sheet")
  } catch Failure.stale {}
  dismissPanel()
}
let other = NSWindow(
  contentRect: host.frame, styleMask: [.titled], backing: .buffered, defer: false)
host.beginSheet(other)
settle()
do {
  _ = try step("snapshot")
  fatalError("Unidentified sheet accepted")
} catch Failure.unsupported {}
host.endSheet(other)
settle()
if ui.keyWindow == nil {
  host.makeKeyAndOrderFront(nil)
  settle()
}
_ = try openRef()
print("Attached panel routing, focus, isolation, stale input and return to parent OK")

// AppKit hosts the contents of the system picker in a separate service.
// Exercise inner controls without requiring Accessibility across processes.
let sheet = NSWindow(
  contentRect: host.frame, styleMask: [.titled], backing: .buffered, defer: false)
sheet.setAccessibilityIdentifier("open-panel")
let name = NSTextField(frame: NSRect(x: 20, y: 80, width: 250, height: 28))
name.placeholderString = "Fixture name"
sheet.contentView!.addSubview(name)
let pick = NSButton(checkboxWithTitle: "Fixture choice", target: nil, action: nil)
pick.frame = NSRect(x: 20, y: 130, width: 250, height: 28)
sheet.contentView!.addSubview(pick)
host.beginSheet(sheet)
settle()
let panelRows = try step("snapshot")["elements"] as! [Object]
let nameRef = panelRows.first { $0["placeholder"] as? String == name.placeholderString }!["ref"]!
let filled = try step("fill", ["ref": nameRef, "text": RussianFixture.drawing])
precondition(filled["effect"] as? String == "valueVerified")
let control = (filled["elements"] as! [Object]).first { $0["title"] as? String == pick.title }!
let result = try step("click", ["ref": control["ref"]!])
precondition(result["effect"] as? String == "changed" && pick.state == .on)
host.endSheet(sheet)
print("Panel controls: verified Unicode field and selection OK")
