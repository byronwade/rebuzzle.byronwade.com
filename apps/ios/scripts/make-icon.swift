import AppKit

/// Draws the 1024x1024 opaque App Store icon from Eve, matching the web `tile()` mark
/// (`apple-touch-icon.png` and `RebuzzleMark` / `EveTile`).
let dimension = 1024
let context = CGContext(
    data: nil,
    width: dimension,
    height: dimension,
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: CGColorSpace(name: CGColorSpace.sRGB)!,
    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
)!

// Flip Y so coordinates match the 512x512 SVG `tile()` grid scaled 2x.
context.translateBy(x: 0, y: CGFloat(dimension))
context.scaleBy(x: 2.0, y: -2.0)

// Royal cobalt game-tile field (#264fc5) with subtle deep-blue tactile base lip (#142976).
context.setFillColor(CGColor(srgbRed: 0x26 / 255.0, green: 0x4f / 255.0, blue: 0xc5 / 255.0, alpha: 1))
context.fill(CGRect(x: 0, y: 0, width: 512, height: 512))

context.setFillColor(CGColor(srgbRed: 0x14 / 255.0, green: 0x29 / 255.0, blue: 0x76 / 255.0, alpha: 1))
context.fill(CGRect(x: 0, y: 484, width: 512, height: 28))

// Eve's smiling eyes and mouth, tilted -6deg at the exact `tile()` origin.
context.saveGState()
context.translateBy(x: 236, y: 296)
context.rotate(by: -6.0 * .pi / 180.0)
context.scaleBy(x: 12.5, y: 12.5)
context.translateBy(x: -18.5, y: -22.5)

context.setStrokeColor(CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1))
context.setLineCap(.round)
context.setLineWidth(4.0)

let eyes = CGMutablePath()
eyes.move(to: CGPoint(x: 13, y: 16))
eyes.addLine(to: CGPoint(x: 13, y: 19))
eyes.move(to: CGPoint(x: 24, y: 16))
eyes.addLine(to: CGPoint(x: 24, y: 19))
context.addPath(eyes)
context.strokePath()

context.setLineWidth(2.8)
let smile = CGMutablePath()
smile.move(to: CGPoint(x: 13, y: 26))
smile.addQuadCurve(to: CGPoint(x: 24, y: 26), control: CGPoint(x: 18.5, y: 31.5))
context.addPath(smile)
context.strokePath()
context.restoreGState()

// Golden 4-point spark (#ffc73d fill, #191e32 rounded ink stroke).
context.saveGState()
context.translateBy(x: 362, y: 160)
context.rotate(by: -6.0 * .pi / 180.0)
context.scaleBy(x: 8.0, y: 8.0)
context.translateBy(x: -33.0, y: -7.25)

let spark = CGMutablePath()
spark.move(to: CGPoint(x: 33, y: 0.5))
for (x, y) in [(35.0, 5.0), (40.0, 7.0), (35.0, 9.0), (33.0, 14.0), (31.0, 9.0), (26.0, 7.0), (31.0, 5.0)] {
    spark.addLine(to: CGPoint(x: x, y: y))
}
spark.closeSubpath()

context.addPath(spark)
context.setFillColor(CGColor(srgbRed: 0xff / 255.0, green: 0xc7 / 255.0, blue: 0x3d / 255.0, alpha: 1))
context.setStrokeColor(CGColor(srgbRed: 0x19 / 255.0, green: 0x1e / 255.0, blue: 0x32 / 255.0, alpha: 1))
context.setLineWidth(1.0)
context.setLineJoin(.round)
context.drawPath(using: .fillStroke)
context.restoreGState()

let bitmap = NSBitmapImageRep(cgImage: context.makeImage()!)
try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
