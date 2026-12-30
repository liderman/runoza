import AppKit

// The picker is native. Only explicitly checked entries cross the process boundary.
struct Choice {
  let id = UUID().uuidString.lowercased()
  let target: Target?
  let launchURL: URL?
  let bundle: String
  var label: String { target?.label ?? launchURL?.deletingPathExtension().lastPathComponent ?? "" }
  init(_ target: Target) {
    self.target = target
    launchURL = nil
    #if FIXTURE
      bundle = target.process.processIdentifier == getpid() ? "Fixture" : ""
    #else
      bundle = target.process.bundleIdentifier ?? ""
    #endif
  }
  init(_ url: URL, _ bundle: String) {
    target = nil
    launchURL = url
    self.bundle = bundle
  }
}

func availableWindows(_ process: NSRunningApplication) -> [Target] {
  let app = AXUIElementCreateApplication(process.processIdentifier)
  AXUIElementSetMessagingTimeout(app, 0.5)
  return (attribute(app, "AXWindows") as? [AXUIElement] ?? []).compactMap { window in
    AXUIElementSetMessagingTimeout(window, 0.5)
    let target = Target(process: process, app: app, window: window)
    return (try? target.check()) == nil ? nil : target
  }
}

func matchesApp(_ request: String, _ name: String?, _ id: String, _ url: URL?) -> Bool {
  [name, id, url?.deletingPathExtension().lastPathComponent].compactMap { $0 }
    .contains { $0.caseInsensitiveCompare(request) == .orderedSame }
}

func candidates(_ request: String? = nil) -> [Choice] {
  let denied: Set<String> = [
    "app.runoza.desktop", "com.apple.systempreferences", "com.apple.passwords",
    "com.apple.keychainaccess", "com.apple.securityagent", "com.apple.terminal",
    "com.googlecode.iterm2", "com.apple.scripteditor2", "com.apple.automator",
    "com.apple.shortcuts", "com.apple.loginwindow", "com.1password.1password",
  ]
  var seen = denied
  var list: [Choice] = []
  for process in NSWorkspace.shared.runningApplications {
    guard let bundle = process.bundleIdentifier?.lowercased() else { continue }
    seen.insert(bundle)
    guard process.activationPolicy == .regular, process.processIdentifier != getppid(),
      !process.isHidden, !denied.contains(bundle)
    else { continue }
    if let request, !matchesApp(request, process.localizedName, bundle, process.bundleURL) {
      continue
    }
    list += availableWindows(process).map(Choice.init)
  }
  for root in ["/Applications", "/System/Applications"] {
    for name in ((try? FileManager.default.contentsOfDirectory(atPath: root)) ?? []).sorted()
    where name.hasSuffix(".app") {
      let url = URL(fileURLWithPath: root).appendingPathComponent(name)
      guard let app = Bundle(url: url), let id = app.bundleIdentifier, app.executableURL != nil,
        url.resolvingSymlinksInPath().path == url.path, seen.insert(id.lowercased()).inserted
      else { continue }
      if let request, !matchesApp(request, nil, id, url) { continue }
      list.append(Choice(url, id))
    }
  }
  return list
}

private final class SharingHelpButton: NSButton {
  var heading = ""

  @objc func showDetails(_ sender: Any?) {
    let details = NSAlert()
    details.messageText = heading
    details.informativeText = toolTip ?? ""
    details.runModal()
  }
}

func choose(_ ru: Bool, entries: [Choice]) -> DesktopSession? {
  let ui = NSApplication.shared
  ui.setActivationPolicy(.accessory)
  let alert = NSAlert()
  alert.messageText = ru ? "Доступ к приложениям Mac" : windowText("Share Mac apps")
  alert.informativeText =
    ru
    ? "По умолчанию доступен только просмотр. Для кликов и ввода включите «Управление». Выберите окна или разрешите запуск приложений. Агент получит доступ к первому окну запущенного приложения. Данные будут видны модели и участникам чата. Доступ на 15 минут. Остановить — ⌘⇧."
    : windowText("View only by default. Enable Control for clicks and typing. Choose windows or allow apps to launch and share their first window. Data goes to the model and chat participants. Sharing lasts 15 minutes. Press ⌘⇧. to stop.")
  let box = NSView(frame: NSRect(x: 0, y: 0, width: 440, height: 326))
  let scroll = NSScrollView(frame: NSRect(x: 0, y: 78, width: 440, height: 248))
  scroll.hasVerticalScroller = true
  scroll.borderType = .bezelBorder
  let height = max(248, entries.count * 30)
  let list = NSView(frame: NSRect(x: 0, y: 0, width: 418, height: height))
  let items = entries.enumerated().map { index, item -> NSButton in
    let label = (item.launchURL == nil ? "" : (ru ? "Запустить · " : windowText("Launch · "))) + item.label
    let button = NSButton(checkboxWithTitle: label, target: nil, action: nil)
    button.frame = NSRect(x: 8, y: height - (index + 1) * 30, width: 405, height: 28)
    button.cell?.lineBreakMode = .byTruncatingTail
    button.toolTip = label
    list.addSubview(button)
    return button
  }
  scroll.documentView = list
  list.scroll(NSPoint(x: 0, y: height))
  box.addSubview(scroll)
  let control = NSButton(
    checkboxWithTitle: ru
      ? "Управление · ввод, клики и запуск приложений"
      : windowText("Control · typing, clicks and app launches"), target: nil, action: nil)
  let visual = NSButton(
    checkboxWithTitle: ru
      ? "Визуальный доступ · снимки окон для модели"
      : windowText("Visual access · send window images to the model"), target: nil, action: nil)
  func addOption(_ option: NSButton, y: CGFloat, detail: String) {
    option.frame = NSRect(x: 0, y: y, width: 410, height: 24)
    let help = SharingHelpButton(frame: NSRect(x: 412, y: y, width: 24, height: 24))
    help.bezelStyle = .helpButton
    help.title = ""
    help.heading = option.title
    help.toolTip = detail
    help.setAccessibilityLabel((ru ? "Подсказка · " : windowText("Help · ")) + option.title)
    help.target = help
    help.action = #selector(SharingHelpButton.showDetails(_:))
    box.addSubview(option)
    box.addSubview(help)
  }
  addOption(control, y: 48, detail:
    ru
    ? "Оставьте выключенным для просмотра открытых окон. Включите, чтобы агент мог нажимать кнопки, вводить текст и запускать выбранные приложения. Подтверждения зависят от режима чата."
    : windowText("Leave off to view open windows only. Turn on to allow clicks, typing and launching selected apps. The chat mode determines which actions require approval."))
  addOption(visual, y: 24, detail:
    ru
    ? "Разрешает передавать снимки выбранных окон и распознанный текст модели и участникам чата. Нужна запись экрана в macOS. Оставьте выключенным, если достаточно описаний элементов."
    : windowText("Shares window images and recognized text with the model and chat participants. Requires Screen Recording in macOS. Leave off if control descriptions are sufficient."))
  let note = NSTextField(
    labelWithString: ru
      ? "В режиме «Полный доступ» действия выполняются без запроса."
      : windowText("Full access allows actions without further prompts."))
  note.textColor = .secondaryLabelColor
  note.font = .systemFont(ofSize: 11)
  note.frame = NSRect(x: 0, y: 0, width: 440, height: 20)
  box.addSubview(note)
  alert.accessoryView = box
  alert.addButton(withTitle: ru ? "Поделиться" : windowText("Share"))
  alert.addButton(withTitle: ru ? "Отмена" : windowText("Cancel"))
  alert.buttons[0].keyEquivalent = ""
  alert.buttons[1].keyEquivalent = "\r"
  ui.activate(ignoringOtherApps: true)
  while true {
    let choice = alert.runModal()
    // Ending a modal session does not guarantee that its window has been
    // removed by the time the helper starts waiting for commands.
    alert.window.orderOut(nil)
    guard choice == .alertFirstButtonReturn else { return nil }
    let choices = entries.indices.filter { items[$0].state == .on }.map { entries[$0] }
    if choices.isEmpty || choices.count > 12 {
      alert.messageText =
        ru ? "Выберите от 1 до 12 окон или приложений" : windowText("Select 1–12 windows or apps")
    } else if control.state != .on && choices.contains(where: { $0.launchURL != nil }) {
      alert.messageText =
        ru ? "Для запуска включите управление" : windowText("Enable control to allow launching")
    } else if visual.state == .on && !CGPreflightScreenCaptureAccess() {
      // Only request system permission after an explicit visual opt-in. If the
      // OS needs a restart, the user can still continue with text alone.
      _ = CGRequestScreenCaptureAccess()
      if CGPreflightScreenCaptureAccess() {
        return DesktopSession(choices, control.state == .on, true)
      }
      alert.messageText = ru ? "Нет доступа к записи экрана" : windowText("Screen Recording is unavailable")
      alert.informativeText =
        ru
        ? "Разрешите запись экрана в настройках macOS и перезапустите Runóza, если потребуется. Можно продолжить без снимков, оставив визуальный доступ выключенным."
        : windowText("Allow Screen Recording in macOS settings and restart Runóza if required. To continue without images, leave visual access off.")
      visual.state = .off
    } else {
      return DesktopSession(choices, control.state == .on, visual.state == .on)
    }
  }
}

func launchApproved(_ item: Choice) throws -> Target {
  guard let url = item.launchURL, Bundle(url: url)?.bundleIdentifier == item.bundle,
    url.resolvingSymlinksInPath().path == url.path,
    NSRunningApplication.runningApplications(withBundleIdentifier: item.bundle).isEmpty
  else { throw Failure.denied }
  let config = NSWorkspace.OpenConfiguration()
  config.activates = true
  config.promptsUserIfNeeded = false
  var started: NSRunningApplication?
  var done = false
  NSWorkspace.shared.openApplication(at: url, configuration: config) { app, _ in
    DispatchQueue.main.async {
      started = app
      done = true
    }
  }
  let until = Date(timeIntervalSinceNow: 8)
  while Date() < until {
    RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.1))
    if !done { continue }
    guard let process = started, process.bundleIdentifier == item.bundle,
      process.bundleURL?.path == url.path
    else { throw Failure.unknown }
    let windows = availableWindows(process)
    if windows.count > 1 { throw Failure.unknown }
    if let target = windows.first { return target }
  }
  throw Failure.unknown
}

protocol Requests { func perform(_ tool: String, _ args: Object) throws -> Object }
extension Session: Requests {}
final class DesktopSession: Requests {
  var choices: [Choice]
  let control: Bool
  private(set) var visual: Bool
  var selected: Choice?
  var session: Session?
  init(_ choices: [Choice], _ control: Bool, _ visual: Bool) {
    self.choices = choices
    self.control = control
    self.visual = visual
    if let item = choices.first(where: { $0.target != nil }) { select(item) }
  }
  func select(_ item: Choice) {
    selected = item
    session = item.target.map { Session($0, control) }
  }
  func state() -> Object {
    var info: Object = [
      "control": control, "visual": visual,
      "label": selected?.label ?? choices.first?.label ?? "Mac", "count": choices.count,
    ]
    if let current = selected { info["active"] = current.id }
    return info
  }
  #if FIXTURE
    var fixtureCandidates: [Choice] = []
  #endif
  private func requestAccess(_ args: Object) throws -> Object {
    guard control, let app = args["app"] as? String, let reason = args["purpose"] as? String,
      (1...80).contains(app.count), (1...200).contains(reason.count),
      app.rangeOfCharacter(from: CharacterSet(charactersIn: "/\\:")) == nil,
      (app + reason).rangeOfCharacter(from: .controlCharacters.union(.newlines)) == nil
    else { throw Failure.denied }
    let name = app.trimmingCharacters(in: .whitespaces)
    guard !name.isEmpty else { throw Failure.denied }
    #if FIXTURE
      let items = fixtureCandidates.filter { $0.target != nil && $0.bundle == name }
    #else
      let items = candidates(name)
    #endif
    guard let first = items.first, !first.bundle.isEmpty,
      items.allSatisfy({
        $0.bundle == first.bundle
          && $0.target?.process.processIdentifier == first.target?.process.processIdentifier
      })
    else { throw Failure.unavailable }
    if let existing = choices.first(where: { choice in
      guard let target = choice.target else { return false }
      return items.contains { $0.target.map { CFEqual(target.window, $0.window) } == true }
    }) {
      select(existing)
      return state()
    }
    guard items.count + choices.count <= 12 else { throw Failure.unsupported }
    let ru = CommandLine.arguments.last == "ru"
    let ui = NSApplication.shared
    ui.setActivationPolicy(.accessory)
    let alert = NSAlert()
    let title = first.target?.process.localizedName ?? first.label
    let launch = first.launchURL != nil
    alert.messageText =
      ru
      ? (launch
        ? "Запустить «\(title)» и разрешить управление?" : "Разрешить управление «\(title)»?")
      : (launch ? windowText("Launch and control {0}?").replacingOccurrences(of: "{0}", with: String(title)) : windowText("Allow control of {0}?").replacingOccurrences(of: "{0}", with: String(title)))
    let images =
      visual
      ? (ru ? " Включены снимки окон." : windowText(" Window images included.")) : ""
    let scope =
      ru
      ? "Окон: \(items.count). Чтение, клики и ввод в этом чате до конца сеанса (до 15 минут). Данные увидят модель и участники чата.\(images) Остановить — ⌘⇧."
      : windowText("{0} window(s). Read, click and type in this chat for the remaining session (up to 15 minutes). Data goes to the model and chat participants.{1} Press ⌘⇧. to stop.").replacingOccurrences(of: "{0}", with: String(items.count)).replacingOccurrences(of: "{1}", with: String(images))
    alert.informativeText =
      first.bundle + "\n\n" + scope + "\n\n"
      + (ru ? "Цель агента — " : windowText("Agent request — ")) + reason
    alert.addButton(withTitle: ru ? "Разрешить" : windowText("Allow"))
    alert.addButton(withTitle: ru ? "Отказать" : windowText("Decline"))
    alert.buttons[0].keyEquivalent = ""
    alert.buttons[1].keyEquivalent = "\r"
    ui.activate(ignoringOtherApps: true)
    let answer = alert.runModal()
    alert.window.orderOut(nil)
    ui.deactivate()
    guard answer == .alertFirstButtonReturn else { return ["declined": true] }
    let approved = launch ? [Choice(try launchApproved(first))] : items
    for item in approved { try item.target?.check() }
    choices += approved
    select(approved[0])
    return state()
  }

  func perform(_ tool: String, _ args: Object) throws -> Object {
    if tool == "computer_request_access" { return try requestAccess(args) }
    if tool == "computer_request_visual" {
      guard control, !choices.isEmpty else { throw Failure.denied }
      guard CGPreflightScreenCaptureAccess() else { throw Failure.screen }
      if !visual {
        let ru = CommandLine.arguments.last == "ru"
        let ui = NSApplication.shared
        ui.setActivationPolicy(.accessory)
        let alert = NSAlert()
        alert.messageText =
          ru ? "Разрешить снимки подключённых окон?" : windowText("Allow images of shared windows?")
        alert.informativeText =
          ru
          ? "До конца сеанса Runóza сможет передавать снимки подключённых окон и распознанный текст модели и участникам чата. Проверьте, нет ли в окнах личных данных. Остановить доступ — ⌘⇧."
          : windowText("For the remainder of this session, Runóza can share window images and recognized text with the model and chat participants. Check for private data first. Press ⌘⇧. to stop.")
        alert.addButton(withTitle: ru ? "Разрешить" : windowText("Allow"))
        alert.addButton(withTitle: ru ? "Отказать" : windowText("Decline"))
        alert.buttons[0].keyEquivalent = ""
        alert.buttons[1].keyEquivalent = "\r"
        ui.activate(ignoringOtherApps: true)
        let answer = alert.runModal()
        alert.window.orderOut(nil)
        ui.deactivate()
        guard answer == .alertFirstButtonReturn else { return ["declined": true] }
        visual = true
      }
      return state()
    }
    if tool == "computer_windows" {
      let windows: [Object] = choices.map {
        [
          "id": $0.id, "label": $0.label, "launch": $0.launchURL != nil,
          "active": $0.id == selected?.id,
        ]
      }
      return ["windows": windows, "control": control, "visual": visual]
    }
    if tool == "computer_select" || tool == "computer_launch" {
      guard let id = args["id"] as? String, let index = choices.firstIndex(where: { $0.id == id })
      else { throw Failure.denied }
      var item = choices[index]
      if tool == "computer_launch" {
        guard control, item.launchURL != nil else { throw Failure.denied }
        item = Choice(try launchApproved(item))
        choices[index] = item
      }
      guard let target = item.target else { throw Failure.notLaunched }
      try target.check()
      select(item)
      return state()
    }
    guard let current = session else { throw Failure.notLaunched }
    if tool == "computer_view" && !visual { throw Failure.denied }
    var result = try current.verified(tool, args)
    if result["elements"] != nil || result["width"] != nil { result["windowScope"] = selected?.id }
    return result
  }
}
