import ExpoModulesCore
import ImageIO
import UIKit
import Vision

/// Reads the printed words on a grocery package, on the phone, with Apple Vision.
/// Photo mode sends only these words to the AI (fast and cheap); the small JPEG is
/// returned only when the caller asks for it, for the photo fallback.
public class GutsyVisionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GutsyVision")

    AsyncFunction("readPackageText") { (uri: String, options: ReadPackageOptions) -> [String: Any] in
      let started = CFAbsoluteTimeGetCurrent()
      let path = uri.hasPrefix("file://") ? String(uri.dropFirst("file://".count)) : uri
      guard let image = UIImage(contentsOfFile: path), let cgImage = image.cgImage else {
        throw PhotoNotReadableException()
      }

      let request = VNRecognizeTextRequest()
      request.recognitionLevel = options.fast ? .fast : .accurate
      request.usesLanguageCorrection = !options.fast
      request.recognitionLanguages = ["en-US"]
      // Ignore tiny print (ingredients, legal text): the name and brand are big.
      request.minimumTextHeight = Float(options.minTextHeight)

      let handler = VNImageRequestHandler(
        cgImage: cgImage,
        orientation: CGImagePropertyOrientation(image.imageOrientation),
        options: [:]
      )
      try handler.perform([request])
      let readMs = Int((CFAbsoluteTimeGetCurrent() - started) * 1000)

      // Vision's boxes are normalized with the origin bottom-left; flip to top-left.
      let lines: [[String: Any]] = (request.results ?? []).compactMap { observation in
        guard let best = observation.topCandidates(1).first else { return nil }
        let box = observation.boundingBox
        return [
          "text": best.string,
          "confidence": Double(best.confidence),
          "x": Double(box.minX),
          "y": Double(1 - box.maxY),
          "width": Double(box.width),
          "height": Double(box.height),
        ]
      }

      var result: [String: Any] = [
        "lines": lines,
        "width": Double(image.size.width),
        "height": Double(image.size.height),
        "readMs": readMs,
      ]
      if options.includeJpeg, let jpeg = Self.smallJpeg(image, maxEdge: CGFloat(options.jpegMaxEdge)) {
        result["jpegBase64"] = jpeg.base64EncodedString()
      }
      result["totalMs"] = Int((CFAbsoluteTimeGetCurrent() - started) * 1000)
      return result
    }
  }

  /// The photo, upright, scaled so its long edge is `maxEdge`, as a JPEG.
  private static func smallJpeg(_ image: UIImage, maxEdge: CGFloat) -> Data? {
    let size = image.size
    let longest = max(size.width, size.height)
    guard longest > 0 else { return nil }
    let scale = min(1, maxEdge / longest)
    let target = CGSize(width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let resized = UIGraphicsImageRenderer(size: target, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: target))
    }
    return resized.jpegData(compressionQuality: 0.6)
  }
}

struct ReadPackageOptions: Record {
  /// `.fast` skips language correction; used only if `.accurate` proves too slow on device.
  @Field var fast: Bool = false
  /// Smallest text to read, as a fraction of the image height.
  @Field var minTextHeight: Double = 0.012
  @Field var includeJpeg: Bool = false
  @Field var jpegMaxEdge: Double = 768
}

final class PhotoNotReadableException: Exception, @unchecked Sendable {
  override var reason: String { "Couldn't open the camera photo." }
}

extension CGImagePropertyOrientation {
  init(_ orientation: UIImage.Orientation) {
    switch orientation {
    case .up: self = .up
    case .upMirrored: self = .upMirrored
    case .down: self = .down
    case .downMirrored: self = .downMirrored
    case .left: self = .left
    case .leftMirrored: self = .leftMirrored
    case .right: self = .right
    case .rightMirrored: self = .rightMirrored
    @unknown default: self = .up
    }
  }
}
