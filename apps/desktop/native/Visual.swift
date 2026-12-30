import AppKit
import ScreenCaptureKit
import Vision

// Vision can take longer than the device job on a cold start. Keep at most
// one recognition request in flight and preserve the image on timeout.
private let recognitionSlot = DispatchSemaphore(value: 1)
struct WindowImage {
  let image: CGImage
  let frame: CGRect
  let windowID: CGWindowID
  func result(ocrTimeout: Double = 13) throws -> Object {
    let bitmap = NSBitmapImageRep(cgImage: image)
    var data: Data?
    for quality in [0.76, 0.55, 0.35] {
      if let bytes = bitmap.representation(using: .jpeg, properties: [.compressionFactor: quality]),
        bytes.count <= 1_048_576
      {
        data = bytes
        break
      }
    }
    guard let data else { throw Failure.unsupported }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["en-US", "ru-RU"]
    request.usesLanguageCorrection = false
    var output: Object = [
      "jpeg": data.base64EncodedString(), "width": image.width, "height": image.height,
      "ocr": [Object](), "ocrIncomplete": true,
    ]
    guard recognitionSlot.wait(timeout: .now()) == .success else { return output }
    let done = DispatchSemaphore(value: 0)
    DispatchQueue.global(qos: .userInitiated).async {
      defer {
        recognitionSlot.signal()
        done.signal()
      }
      try? VNImageRequestHandler(cgImage: image).perform([request])
    }
    guard done.wait(timeout: .now() + ocrTimeout) == .success else {
      request.cancel()
      return output
    }
    guard let recognized = request.results else { return output }
    var lines: [Object] = []
    var remaining = 8000
    for result in recognized.prefix(100) {
      guard let best = result.topCandidates(1).first, best.confidence > 0.35 else { continue }
      let box = result.boundingBox
      let text = String(best.string.prefix(180))
      remaining -= text.utf8.count
      if remaining < 0 { break }
      lines.append([
        "text": text, "x": Int(box.midX * CGFloat(image.width)),
        "y": Int((1 - box.midY) * CGFloat(image.height)),
      ])
    }
    output["ocr"] = lines
    output.removeValue(forKey: "ocrIncomplete")
    return output
  }
  func point(_ args: Object, _ x: String = "x", _ y: String = "y") throws -> CGPoint {
    guard let px = args[x] as? Int, let py = args[y] as? Int, px >= 0, py >= 0, px < image.width,
      py < image.height
    else { throw Failure.stale }
    return CGPoint(
      x: frame.minX + (CGFloat(px) + 0.5) * frame.width / CGFloat(image.width),
      y: frame.minY + (CGFloat(py) + 0.5) * frame.height / CGFloat(image.height))
  }
  func matches(_ newer: WindowImage, near point: CGPoint) -> Bool {
    guard frame == newer.frame, windowID == newer.windowID, image.width == newer.image.width,
      image.height == newer.image.height
    else { return false }
    let x = (point.x - frame.minX) * CGFloat(image.width) / frame.width
    let y = (point.y - frame.minY) * CGFloat(image.height) / frame.height
    let area = CGRect(x: x - 24, y: y - 18, width: 48, height: 36).integral.intersection(
      CGRect(x: 0, y: 0, width: image.width, height: image.height))
    func pixels(_ src: CGImage) -> [UInt8]? {
      guard let patch = src.cropping(to: area) else { return nil }
      var out = [UInt8](repeating: 0, count: patch.width * patch.height * 4)
      let ok = out.withUnsafeMutableBytes { base in
        guard
          let ctx = CGContext(
            data: base.baseAddress, width: patch.width, height: patch.height, bitsPerComponent: 8,
            bytesPerRow: 4 * patch.width, space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return false }
        ctx.draw(patch, in: CGRect(x: 0, y: 0, width: patch.width, height: patch.height))
        return true
      }
      return ok ? out : nil
    }
    guard let a = pixels(image), let b = pixels(newer.image), a.count == b.count else {
      return false
    }
    let changed = a.indices.filter { abs(Int(a[$0]) - Int(b[$0])) > 28 }.count
    return changed * 100 < a.count * 4
  }
}

func capture(_ target: Target) throws -> WindowImage {
  guard CGPreflightScreenCaptureAccess() else { throw Failure.screen }
  try target.checkSurface()
  guard let frame = rect(target.surface) else { throw Failure.unavailable }
  let pid = target.process.processIdentifier
  let title = string(target.surface, "AXTitle")
  let result = try captureImage(pid, frame, title)
  try target.checkSurface()
  guard rect(target.surface) == frame, string(target.surface, "AXTitle") == title else {
    throw Failure.stale
  }
  return result
}
func captureImage(_ pid: pid_t, _ frame: CGRect, _ title: String) throws -> WindowImage {
  var finished = false
  var result: WindowImage?
  SCShareableContent.getExcludingDesktopWindows(true, onScreenWindowsOnly: true) { content, _ in
    let matches =
      content?.windows.filter {
        $0.owningApplication?.processID == pid && $0.frame.equalTo(frame) && $0.windowLayer == 0
      } ?? []
    guard matches.count == 1, let window = matches.first,
      title.isEmpty || window.title == nil || window.title?.isEmpty == true
        || window.title?.hasPrefix(title) == true
    else {
      DispatchQueue.main.async { finished = true }
      return
    }
    let filter = SCContentFilter(desktopIndependentWindow: window)
    let config = SCStreamConfiguration()
    let ratio = min(1, 1440 / max(frame.width, frame.height))
    config.width = max(1, Int(frame.width * ratio))
    config.height = max(1, Int(frame.height * ratio))
    config.ignoreShadowsSingleWindow = true
    config.showsCursor = false
    SCScreenshotManager.captureImage(contentFilter: filter, configuration: config) { image, _ in
      DispatchQueue.main.async {
        if let image { result = WindowImage(image: image, frame: frame, windowID: window.windowID) }
        finished = true
      }
    }
  }
  let until = Date(timeIntervalSinceNow: 4)
  while !finished && Date() < until { RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.02)) }
  guard let result else { throw Failure.unavailable }
  return result
}
