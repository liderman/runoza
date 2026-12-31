// Opt-in on an idle Mac with Accessibility. The only possible target is
// the child we create here. The real NSOpenPanel must be in icon view.
let ui = NSApplication.shared
let child = CommandLine.arguments.last == "--host"
ui.setActivationPolicy(child ? .regular : .accessory)
ui.finishLaunching()
let name = RussianFixture.file
let destination = RussianFixture.directory
let other = "Example copy.txt"
let title = "Runoza Panel Fixture"
let success = "Verified exact file URL"

final class PickerButton: NSButton {
  var folder: URL!
  @objc func presentPanel() {
    let panel = NSOpenPanel()
    panel.directoryURL = folder
    panel.prompt = "Open fixture file"
    panel.beginSheetModal(for: window!) { result in
      let expected = self.folder.appendingPathComponent(destination).appendingPathComponent(name)
        .resolvingSymlinksInPath()
      self.title =
        result == .OK && panel.url?.resolvingSymlinksInPath() == expected
        ? success : (result == .cancel ? "Cancelled" : "Unexpected selection")
    }
  }
}

if child {
  let win = NSWindow(
    contentRect: NSRect(x: 160, y: 130, width: 900, height: 610),
    styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
  win.title = title
  let button = PickerButton(frame: NSRect(x: 100, y: 240, width: 240, height: 40))
  button.folder = URL(fileURLWithPath: CommandLine.arguments[1])
  button.title = "Show picker"
  button.target = button
  button.action = #selector(PickerButton.presentPanel)
  win.contentView!.addSubview(button)
  win.makeKeyAndOrderFront(nil)
  ui.activate(ignoringOtherApps: true)
  DispatchQueue.main.asyncAfter(deadline: .now() + 60) { exit(0) }
  ui.run()
  exit(0)
}

func verifyPanel() throws {
  guard AXIsProcessTrusted() else { throw Failure.denied }
  let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
  try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
  defer { try? FileManager.default.removeItem(at: folder) }
  let output = folder.appendingPathComponent(destination)
  try FileManager.default.createDirectory(at: output, withIntermediateDirectories: false)
  try Data("expected".utf8).write(to: output.appendingPathComponent(name))
  // A basename match alone must not satisfy this test.
  for item in [name, other] {
    try Data("fixture".utf8).write(to: folder.appendingPathComponent(item))
  }
  let host = Process()
  host.executableURL = Bundle.main.executableURL!
  host.arguments = [folder.path, "--host"]
  try host.run()
  defer { if host.isRunning { host.terminate() } }
  var found: Target?
  for _ in 0..<50 {
    RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.2))
    guard host.isRunning, let app = NSRunningApplication(processIdentifier: host.processIdentifier)
    else { continue }
    if let target = availableWindows(app).first(where: { string($0.window, "AXTitle") == title }) {
      found = target
      break
    }
  }
  guard let target = found else { throw Failure.unavailable }
  let driver = DesktopSession([Choice(target)], true, false)
  func step(_ tool: String, _ args: Object = [:]) throws -> [Object] {
    let state = try driver.perform("computer_" + tool, args)
    send(
      state.filter { ["effect", "fileDialog", "modal", "frontmost", "delivery"].contains($0.key) })
    guard state["effect"] as? String != "unknown", state["frontmost"] as? Bool == true,
      let rows = state["elements"] as? [Object]
    else { throw Failure.stale }
    return rows
  }
  func click(_ rows: [Object], _ label: String) throws -> [Object] {
    let matches = rows.filter { $0["title"] as? String == label && $0["click"] != nil }
    guard matches.count == 1, let ref = matches.first?["ref"] else { throw Failure.unsupported }
    return try step("click", ["ref": ref])
  }
  let opened = try click(step("focus"), "Show picker")
  guard opened.contains(where: { $0["role"] as? String == "AXSheet" }) else {
    throw Failure.unavailable
  }
  let active = try step("focus")
  if let cancel = active.first(where: {
    ["Cancel", RussianFixture.cancel, RussianFixture.cancelVerb].contains($0["title"] as? String ?? "")
  })?["title"] as? String {
    _ = try click(active, cancel)
    let parent = try step("snapshot")
    guard parent.contains(where: { $0["title"] as? String == "Cancelled" }) else {
      throw Failure.stale
    }
    print("Returned from unintended Open panel")
    _ = try click(parent, "Cancelled")
  }
  let chosen = try click(step("find", ["text": name]), name)
  guard
    chosen.contains(where: { $0["title"] as? String == name && $0["selected"] as? Bool == true }),
    let session = driver.session,
    let second = session.refs.first(where: { $0.1["title"] as? String == other }),
    let icon = FileIcon(second.0, in: session.target)
  else { throw Failure.unsupported }
  // Simulate user selection while an action awaits confirmation.
  try icon.select()
  RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.3))
  do {
    _ = try click(chosen, "Open fixture file")
    throw Failure.unknown
  } catch Failure.stale { print("Stale confirmation rejected") }
  let fresh = try step("snapshot")
  guard
    fresh.contains(where: { $0["title"] as? String == other && $0["selected"] as? Bool == true })
  else { throw Failure.stale }
  let restored = try click(fresh, name)
  guard
    restored.contains(where: {
      $0["title"] as? String == name && $0["selected"] as? Bool == true
    })
  else { throw Failure.stale }
  let entry = try step("key", ["key": "Meta+Shift+g"])
  guard let field = entry.first(where: { $0["pathField"] != nil && $0["focused"] != nil }),
    let ref = field["ref"],
    !entry.contains(where: { $0["title"] as? String == "Open fixture file" })
  else { throw Failure.unsupported }
  let path = output.appendingPathComponent(name).path
  let filled = try step("fill", ["ref": ref, "text": path])
  guard filled.contains(where: { $0["pathField"] != nil && $0["value"] as? String == path })
  else { throw Failure.unknown }
  let arrived = try step("key", ["key": "Enter"])
  guard
    arrived.contains(where: {
      $0["title"] as? String == name && $0["selected"] as? Bool == true
    }), !arrived.contains(where: { $0["title"] as? String == other })
  else { throw Failure.stale }
  _ = try click(arrived, "Open fixture file")
  let final = try step("snapshot")
  guard final.contains(where: { $0["title"] as? String == success }) else { throw Failure.unknown }
  print(success)
}
do { try verifyPanel() } catch {
  print("Failed:", error)
  exit(1)
}
