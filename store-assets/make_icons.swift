// Builds every app icon and in-app logo from one square logo image.
// Usage: swift store-assets/make_icons.swift   (run from the repository root)
import AppKit

let source = NSImage(contentsOfFile: "store-assets/logo-source.png")!
let cg = source.cgImage(forProposedRect: nil, context: nil, hints: nil)!

// The background colour as it comes out after drawing to sRGB, so fills match the image exactly.
let sample: [UInt8] = {
  var px = [UInt8](repeating: 0, count: 4)
  let c = CGContext(data: &px, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
                    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.draw(cg.cropping(to: CGRect(x: 4, y: 4, width: 8, height: 8))!, in: CGRect(x: 0, y: 0, width: 1, height: 1))
  return px
}()
let background = CGColor(srgbRed: CGFloat(sample[0]) / 255, green: CGFloat(sample[1]) / 255, blue: CGFloat(sample[2]) / 255, alpha: 1)

enum Shape { case square, rounded, circle }

/// `scale` is the logo image's width as a share of the canvas.
func write(_ path: String, size: Int, scale: CGFloat, shape: Shape, fill: Bool = true) {
  let space = CGColorSpace(name: CGColorSpace.sRGB)!
  let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                      space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.interpolationQuality = .high
  let full = CGRect(x: 0, y: 0, width: size, height: size)
  switch shape {
  case .circle: ctx.addEllipse(in: full); ctx.clip()
  case .rounded: ctx.addPath(CGPath(roundedRect: full, cornerWidth: CGFloat(size) * 0.18, cornerHeight: CGFloat(size) * 0.18, transform: nil)); ctx.clip()
  case .square: break
  }
  if fill { ctx.setFillColor(background); ctx.fill(full) }
  let w = CGFloat(size) * scale
  ctx.draw(cg, in: CGRect(x: (CGFloat(size) - w) / 2, y: (CGFloat(size) - w) / 2, width: w, height: w))
  let png = NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!
  try! FileManager.default.createDirectory(atPath: (path as NSString).deletingLastPathComponent, withIntermediateDirectories: true)
  try! png.write(to: URL(fileURLWithPath: path))
}

let res = "android/app/src/main/res"
for (density, factor) in [("mdpi", 1.0), ("hdpi", 1.5), ("xhdpi", 2.0), ("xxhdpi", 3.0), ("xxxhdpi", 4.0)] {
  let legacy = Int(48 * factor)
  write("\(res)/mipmap-\(density)/ic_launcher.png", size: legacy, scale: 1.12, shape: .rounded)
  write("\(res)/mipmap-\(density)/ic_launcher_round.png", size: legacy, scale: 1.02, shape: .circle)
  // Adaptive icons: only the middle 66 of 108dp is sure to be visible.
  write("\(res)/mipmap-\(density)/ic_launcher_foreground.png", size: Int(108 * factor), scale: 0.68, shape: .square)
}
write("\(res)/drawable-xxxhdpi/splash_logo.png", size: 800, scale: 1.0, shape: .square)
write("src/assets/logo.png", size: 512, scale: 1.04, shape: .square)
write("store-assets/Logo.png", size: 512, scale: 1.06, shape: .square)

print("background", String(format: "#%02x%02x%02x", sample[0], sample[1], sample[2]))
