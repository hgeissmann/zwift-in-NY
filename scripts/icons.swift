// Run from the repository root with "swift scripts/icons.swift" on a Mac.
// Draw at each target size to keep the wheels and frame clear in the toolbar.
import CoreGraphics
import Foundation
import ImageIO

func render(size: Int) throws {
  let small = size <= 24
  let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
  let context = CGContext(
    data: nil, width: size, height: size, bitsPerComponent: 8,
    bytesPerRow: size * 4, space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  let factor = CGFloat(size) / 128
  context.translateBy(x: 0, y: CGFloat(size))
  context.scaleBy(x: factor, y: -factor)
  context.setAllowsAntialiasing(true)
  context.setLineCap(.round)
  context.setLineJoin(.round)
  let pine = CGColor(srgbRed: 0.045, green: 0.14, blue: 0.13, alpha: 1)
  let lime = CGColor(srgbRed: 0.745, green: 0.99, blue: 0.49, alpha: 1)
  let ice = CGColor(srgbRed: 0.92, green: 1, blue: 0.95, alpha: 1)
  context.setFillColor(pine)
  context.addPath(
    CGPath(
      roundedRect: CGRect(x: 0, y: 0, width: 128, height: 128),
      cornerWidth: 29, cornerHeight: 29, transform: nil))
  context.fillPath()
  func line(_ points: [(CGFloat, CGFloat)], color: CGColor, width: CGFloat) {
    context.setStrokeColor(color)
    context.setLineWidth(width)
    context.addLines(between: points.map { CGPoint(x: $0.0, y: $0.1) })
    context.strokePath()
  }
  if !small {
    // A compact skyline above the top tube.
    context.setFillColor(lime)
    for (x, y, w) in [(45, 30, 9), (58, 24, 14), (61, 18, 8), (64, 11, 2), (76, 34, 8)] {
      context.fill(CGRect(x: x, y: y, width: w, height: 44 - y))
    }
  } else {
    context.translateBy(x: 0, y: -12)
  }
  let y: CGFloat = small ? 90 : 89
  let radius: CGFloat = small ? 20 : 19
  let rim: CGFloat = small ? 9 : 7
  context.setStrokeColor(ice)
  context.setLineWidth(rim)
  for x: CGFloat in [32, 96] {
    context.strokeEllipse(
      in: CGRect(x: x - radius, y: y - radius, width: radius * 2, height: radius * 2))
  }
  let frame: CGFloat = small ? 10 : 8
  line([(32, y), (48, 57), (84, 57), (61, y), (32, y)], color: lime, width: frame)
  line([(61, y), (42, 45)], color: lime, width: frame)
  line([(34, 45), (49, 45)], color: lime, width: frame)
  line([(96, y), (78, 40), (95, 40)], color: lime, width: frame)
  let file = URL(fileURLWithPath: "extension/icons/ride-\(size).png")
  let output = CGImageDestinationCreateWithURL(file as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(output, context.makeImage()!, nil)
  guard CGImageDestinationFinalize(output) else { throw CocoaError(.fileWriteUnknown) }
}
for size in [16, 24, 32, 48, 128] { try render(size: size) }
