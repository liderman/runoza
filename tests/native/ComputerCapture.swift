guard let testTitle = ProcessInfo.processInfo.environment["RUNOZA_TEST_ZED_TITLE"],
  !testTitle.isEmpty
else { fatalError("Set RUNOZA_TEST_ZED_TITLE to the disposable test file name") }
// Optional local smoke test. Never save pixels, OCR text, window titles or process IDs.
guard CGPreflightScreenCaptureAccess() else {
  send(["error": Failure.screen.rawValue])
  exit(1)
}
let visible =
  CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
  as? [Object] ?? []
guard let testBundle = ProcessInfo.processInfo.environment["RUNOZA_TEST_APP_BUNDLE"], !testBundle.isEmpty,
  let appTitle = ProcessInfo.processInfo.environment["RUNOZA_TEST_APP_TITLE"], !appTitle.isEmpty
else { fatalError("Set RUNOZA_TEST_APP_BUNDLE and RUNOZA_TEST_APP_TITLE") }
for (bundle, expected) in [("dev.zed.Zed", testTitle), (testBundle, appTitle)] {
  guard let process = NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first,
    let entry = visible.first(where: { window in
      window[kCGWindowOwnerPID as String] as? pid_t == process.processIdentifier
        && window[kCGWindowLayer as String] as? Int == 0
        && (window[kCGWindowName as String] as? String ?? "").contains(expected)
    }), let bounds = entry[kCGWindowBounds as String] as? Object,
    let frame = CGRect(dictionaryRepresentation: bounds as CFDictionary),
    let title = entry[kCGWindowName as String] as? String
  else {
    send(["app": bundle, "status": "expected visible window absent"])
    exit(1)
  }
  do {
    let a = try captureImage(process.processIdentifier, frame, title)
    let result = try a.result(ocrTimeout:60)
    let b = try captureImage(process.processIdentifier, frame, title)
    let count = (result["ocr"] as? [Object])?.count ?? 0
    send([
      "app": bundle, "ocrLines": count, "width": a.image.width, "height": a.image.height,
      "stableWindow": a.windowID == b.windowID,
    ])
    precondition(count > 0 && a.windowID == b.windowID)
  } catch {
    send(["app": bundle, "status": "capture failed"])
    exit(1)
  }
}
