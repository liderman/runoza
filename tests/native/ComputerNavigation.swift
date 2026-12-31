// Explicit, read-only smoke test of the production navigation path.
// Run on an idle Mac with the test app open. Only opens settings, a provider and
// the model popup. Never sends a message or reads a provider credential.
let ui = NSApplication.shared
ui.setActivationPolicy(.accessory)
ui.finishLaunching()
func navigationCheck() throws {
  if !AXIsProcessTrusted() && CommandLine.arguments.contains("--request") {
    let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
    _ = AXIsProcessTrustedWithOptions(opts)
    let deadline = Date(timeIntervalSinceNow: 480)
    send(["waiting": "Accessibility"])
    while !AXIsProcessTrusted() && Date() < deadline {
      RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.5))
    }
  }
  guard AXIsProcessTrusted() else { throw Failure.denied }
  let fixture =
    CommandLine.arguments.contains("--fixture")
    ? NSWorkspace.shared.runningApplications.first(where: { app in
      app.bundleIdentifier == "com.github.Electron"
        && availableWindows(app).contains(where: {
          string($0.window, "AXTitle") == "Runoza navigation fixture"
        })
    })?.processIdentifier : nil
  if CommandLine.arguments.contains("--fixture") && fixture == nil { throw Failure.unavailable }
  let bundle = ProcessInfo.processInfo.environment["RUNOZA_TEST_APP_BUNDLE"] ?? ""
  guard fixture != nil || !bundle.isEmpty else { throw Failure.unavailable }
  let app =
    fixture.flatMap { NSRunningApplication(processIdentifier: $0) }
    ?? NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first
  guard let app,
    let target = availableWindows(app).first(where: {
      fixture == nil
        ? $0.process.bundleIdentifier == bundle
        : $0.process.processIdentifier == fixture
          && string($0.window, "AXTitle") == "Runoza navigation fixture"
    })
  else { throw Failure.unavailable }
  let driver = DesktopSession([Choice(target)], true, false)
  func step(_ name: String, _ args: Object = [:]) throws -> Object {
    try driver.perform("computer_" + name, args)
  }
  func search(_ label: String) throws -> [Object] {
    try step("find", ["text": label])["elements"] as? [Object] ?? []
  }
  func click(_ label: String, _ exact: Bool = true) throws {
    let found = try search(label)
    let matches = found.filter { row in
      row["click"] != nil && row["hintOnly"] == nil
        && ["title", "label", "value"].contains { key in
          let text = row[key] as? String ?? ""
          return exact ? text == label : text.contains(label)
        }
    }
    guard let ref = matches.first?["ref"] else {
      send(["missing": label, "roles": found.compactMap { $0["role"] as? String }])
      throw Failure.unavailable
    }
    let result = try step("click", ["ref": ref])
    send([
      "step": label, "effect": result["effect"] ?? "none", "method": result["method"] ?? "AXPress",
    ])
  }
  _ = try step("focus")
  if try fixture == nil && search("Model settings").isEmpty { try click("Settings") }
  if fixture == nil { try click("Model settings") }
  try click("OpenAI")
  guard try search("Add model").contains(where: { $0["click"] != nil }) else {
    send(["failed": "provider panel"])
    throw Failure.unknown
  }
  if fixture == nil { try click("Back to workspace") }
  let pops = try search("AXPopUpButton")
  let popup = pops.first { row in
    ["title", "label", "value"].contains { key in
      let value = row[key] as? String ?? ""
      return value.hasPrefix("OpenAI/") || value == "Choose model"
    }
  }
  guard let ref = popup?["ref"] else {
    send(["failed": "popup not found", "count": pops.count])
    throw Failure.unavailable
  }
  let result = try step("click", ["ref": ref])
  send(["popup": result["effect"] ?? "unknown"])
  guard
    try search("Search models").contains(where: {
      $0["role"] as? String == "AXTextField" || $0["role"] as? String == "AXComboBox"
    }) || (try search("AXList")).contains(where: { $0["role"] as? String == "AXList" })
  else { throw Failure.unknown }
  if fixture == nil {
    _ = try step("snapshot")
    _ = try step("key", ["key": "Escape"])
    guard try search("Search models").isEmpty else { throw Failure.unknown }
  }
  send(["ok": "provider panel and real popup"])
}
do { try navigationCheck() } catch {
  send(["error": (error as? Failure)?.rawValue ?? "failed"])
  exit(1)
}
