#if FIELDS_ONLY
  let testTitle = ""
#else
  guard let testTitle = ProcessInfo.processInfo.environment["RUNOZA_TEST_ZED_TITLE"],
    !testTitle.isEmpty
  else { fatalError("Set RUNOZA_TEST_ZED_TITLE to the disposable test file name") }
#endif
// Explicit opt-in local regression. Only app names and pass/fail states go to stdout.
// Never type in an editor buffer or submit a chat. Use a disposable file and an empty search panel.
func settle(_ seconds: Double = 0.4) {
  RunLoop.main.run(until: Date(timeIntervalSinceNow: seconds))
}
func checkLive() throws {
  guard let bundle = ProcessInfo.processInfo.environment["RUNOZA_TEST_APP_BUNDLE"], !bundle.isEmpty else { throw Failure.unavailable }
  let app = NSApplication.shared
  app.setActivationPolicy(.accessory)
  app.finishLaunching()
  if !AXIsProcessTrusted() {
    let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
    _ = AXIsProcessTrustedWithOptions(opts)
  }
  let deadline = Date(timeIntervalSinceNow: 300)
  if !AXIsProcessTrusted() {
    send(["waiting": "Accessibility"])
    while !AXIsProcessTrusted() && Date() < deadline { settle(0.5) }
    guard AXIsProcessTrusted() else { throw Failure.denied }
    let ready = NSAlert()
    ready.messageText = "Verify the search field"
    ready.informativeText =
      "Click Start to test typing and clearing text in an empty search field."
    ready.addButton(withTitle: "Start")
    ready.addButton(withTitle: "Cancel")
    app.activate(ignoringOtherApps: true)
    guard ready.runModal() == .alertFirstButtonReturn else { return }
  }
  // Request one permission at a time. Never start sending events while
  // the user is still in System Settings.
  #if !FIELDS_ONLY
    if !CGPreflightScreenCaptureAccess() {
      _ = CGRequestScreenCaptureAccess()
      let wait = NSAlert()
      wait.messageText = "Check Screen Recording access"
      wait.informativeText =
        "After choosing permissions, close this dialog and restart the test manually."
      wait.addButton(withTitle: "Finish")
      _ = wait.runModal()
      throw Failure.screen
    }
  #endif
  func get(_ bundle: String) throws -> Target {
    guard
      let running = NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first,
      let t = availableWindows(running).first(where: {
        bundle != "dev.zed.Zed" || $0.label.contains(testTitle)
      })
    else { throw Failure.unavailable }
    return t
  }
  let searchApp = try get(bundle)
  #if FIELDS_ONLY
    let entries = [Choice(searchApp)]
  #else
    let zed = try get("dev.zed.Zed")
    let entries = [Choice(zed), Choice(searchApp)]
  #endif
  let scope = DesktopSession(entries, true, true)
  func step(_ name: String, _ args: Object = [:]) throws -> Object {
    let value = try scope.perform("computer_" + name, args)
    send(["ok": name])
    return value
  }
  _ = try step("windows")
  #if !FIELDS_ONLY
    _ = try step("focus")
    settle()
    _ = try step("snapshot")
    if CGPreflightScreenCaptureAccess() {
      let visual = try step("view")
      guard (visual["ocr"] as? [Object])?.isEmpty == false else { throw Failure.unsupported }
      send(["ok": "Zed OCR"])
    }
    _ = try step("key", ["key": "Meta+f"])
    settle()
    _ = try step("snapshot")
    _ = try step("key", ["key": "Escape"])
    settle()
    _ = try step("select", ["id": entries[1].id])
  #endif
  _ = try step("focus")
  settle()
  func searchField(_ observation: Object) -> Object? {
    (observation["elements"] as? [Object])?.first { row in
      guard let role = row["role"] as? String, ["AXComboBox", "AXTextField"].contains(role),
        row["fill"] as? Bool == true
      else { return false }
      return ["title", "label", "placeholder"].contains(where: {
        (row[$0] as? String)?.contains("Search actions, tasks, or files") == true
      })
    }
  }
  var snapshot = try step("snapshot")
  if searchField(snapshot) == nil {
    guard let rows = snapshot["elements"] as? [Object],
      let search = rows.first(where: { row in
        row["click"] as? Bool == true
          && (row["title"] as? String == "Search" || row["label"] as? String == "Search")
      }), let ref = search["ref"] as? Int
    else { throw Failure.unsupported }
    _ = try step("click", ["ref": ref])
    settle(1)
    snapshot = try step("snapshot")
  }
  guard let field = searchField(snapshot), let ref = field["ref"] as? Int,
    (field["value"] as? String ?? "").isEmpty
  else { throw Failure.unsupported }
  send(["ok": "empty search verified"])
  let marker = "RunozaQA"
  _ = try step("fill", ["text": marker, "ref": ref])
  settle(1)
  let changed = try step("wait", ["text": marker])
  guard let rows = changed["elements"] as? [Object],
    let markerField = rows.first(where: {
      $0["value"] as? String == marker && $0["fill"] as? Bool == true
    }),
    let clear = markerField["ref"] as? Int
  else { throw Failure.unknown }
  send(["ok": "marker verified"])
  _ = try step("fill", ["ref": clear, "text": ""])
  settle(1)
  guard let clean = searchField(try step("snapshot")), (clean["value"] as? String ?? "").isEmpty
  else { throw Failure.unknown }
  _ = try step("key", ["key": "Escape"])
  settle(1)
  guard searchField(try step("snapshot")) == nil else { throw Failure.unknown }
  send(["ok": "App search, verification and cleanup"])
}
do { try checkLive() } catch {
  send(["error": (error as? Failure)?.rawValue ?? "failed"])
  exit(1)
}
