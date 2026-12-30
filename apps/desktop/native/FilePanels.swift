import AppKit

func axElement(_ node: AXUIElement, _ key: String) -> AXUIElement? {
  guard let value = attribute(node, key), CFGetTypeID(value) == AXUIElementGetTypeID() else {
    return nil
  }
  return (value as! AXUIElement)
}

// A grant belongs to the original window. A file panel is a temporary input
// surface within it, never a new grant for another window or process.
extension Target {
  var surface: AXUIElement { panel ?? window }
  var pathEntry: Bool {
    panel.map { string($0, "AXIdentifier") == "GoToWindow" } ?? false
  }
  var panelKind: String? {
    guard let panel else { return nil }
    if pathEntry { return "path" }
    return string(panel, "AXIdentifier") == "open-panel" ? "open" : "save"
  }

  private func attachedSheets(_ parent: AXUIElement) -> Set<AXUIElement> {
    // AppKit may omit AXSheets and AXModal entirely, but still put the
    // sheet in AXChildren and return it as the app's AXFocusedWindow.
    var sheets = Set(attribute(parent, "AXSheets") as? [AXUIElement] ?? [])
    for child in attribute(parent, "AXChildren") as? [AXUIElement] ?? []
    where string(child, "AXRole") == "AXSheet" {
      sheets.insert(child)
    }
    return sheets
  }

  func currentPanel() throws -> AXUIElement? {
    let sheets = attachedSheets(window)
    guard !sheets.isEmpty else { return nil }
    guard sheets.count == 1, let sheet = sheets.first,
      string(sheet, "AXRole") == "AXSheet",
      ["open-panel", "save-panel"].contains(string(sheet, "AXIdentifier")),
      equal(attribute(sheet, "AXParent"), window),
      equal(attribute(sheet, "AXWindow"), window),
      let bounds = rect(sheet), !bounds.isEmpty
    else { throw Failure.unsupported }
    let children = attachedSheets(sheet)
    guard !children.isEmpty else { return sheet }
    guard children.count == 1, let entry = children.first,
      string(entry, "AXRole") == "AXSheet", string(entry, "AXIdentifier") == "GoToWindow",
      equal(attribute(entry, "AXParent"), sheet),
      equal(attribute(entry, "AXWindow"), window),
      let frame = rect(entry), !frame.isEmpty
    else { throw Failure.unsupported }
    return entry
  }

  // AppKit hosts the picker in an XPC service. A key sent to the document
  // process can reach its event monitor without reaching the file picker.
  // Match by AX identity, even when several apps have a picker open.
  func pathService(for focus: AXUIElement) throws -> pid_t {
    let bundle = "com.apple.appkit.xpc.openAndSavePanelService"
    let candidates = NSRunningApplication.runningApplications(withBundleIdentifier: bundle).filter {
      guard let url = $0.bundleURL,
        url.path.hasPrefix("/System/Library/Frameworks/AppKit.framework/"),
        url.lastPathComponent == bundle + ".xpc", !$0.isTerminated
      else { return false }
      let service = AXUIElementCreateApplication($0.processIdentifier)
      AXUIElementSetMessagingTimeout(service, 0.5)
      return equal(attribute(service, "AXFocusedUIElement"), focus)
    }
    guard candidates.count == 1, let service = candidates.first, panel != nil,
      contains(focus), equal(attribute(app, "AXFocusedUIElement"), focus)
    else { throw Failure.stale }
    try requireFocus()
    return service.processIdentifier
  }

  func checkSurface() throws {
    try check()
    guard try currentPanel() == panel else { throw Failure.stale }
  }

  var focusedSurface: Bool {
    equal(attribute(app, "AXFocusedWindow"), surface)
  }

  func contains(_ node: AXUIElement) -> Bool {
    guard let panel else {
      return CFEqual(node, window) || equal(attribute(node, "AXWindow"), window)
    }
    // XPC controls may name the host window in AXWindow. That alone would
    // also admit controls behind the sheet, so prove the parent chain.
    if equal(attribute(node, "AXWindow"), panel) { return true }
    var cursor: AXUIElement? = node
    for _ in 0...40 {
      guard let item = cursor else { break }
      if CFEqual(item, panel) { return true }
      if CFEqual(item, window) { break }
      cursor = axElement(item, "AXParent")
    }
    return false
  }
}

// In icon view, AXFocused on the image only moves the cursor. The collection
// accepts the image's group as its selected child. This must not press Open.
struct FileIcon {
  let group: AXUIElement
  let list: AXUIElement

  init?(_ image: AXUIElement, in target: Target) {
    guard target.panelKind == "open", string(image, "AXRole") == "AXImage",
      let group = axElement(image, "AXParent"), string(group, "AXRole") == "AXGroup",
      let section = axElement(group, "AXParent"), string(section, "AXSubrole") == "AXSectionList",
      let list = axElement(section, "AXParent"), string(list, "AXSubrole") == "AXCollectionList",
      target.contains(list)
    else { return nil }
    var settable: DarwinBoolean = false
    guard
      AXUIElementIsAttributeSettable(list, "AXSelectedChildren" as CFString, &settable) == .success,
      settable.boolValue
    else { return nil }
    self.group = group
    self.list = list
  }
  func select() throws {
    guard
      AXUIElementSetAttributeValue(list, "AXSelectedChildren" as CFString, [group] as CFArray)
        == .success
    else {
      throw Failure.unknown
    }
  }
}

// A panel's Open button can stay identical while the user changes the
// selected file during approval. Keep the selection local, even on find().
struct PanelSelection {
  let list: AXUIElement
  let key: String
  let items: [AXUIElement]
  let names: [String]

  init?(_ list: AXUIElement, role: String) {
    let key = role == "AXList" ? "AXSelectedChildren" : "AXSelectedRows"
    guard let items = attribute(list, key) as? [AXUIElement] else { return nil }
    self.list = list
    self.key = key
    self.items = items
    names = items.map { string($0, "AXIdentifier") }
  }

  func check() throws {
    guard let current = attribute(list, key) as? [AXUIElement], items == current,
      current.map({ string($0, "AXIdentifier") }) == names
    else { throw Failure.stale }
  }
}
