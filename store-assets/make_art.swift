// Draws the Play Store feature graphic (1024x500). Icons come from make_icons.swift.
// Run from the repo root: swift store-assets/make_art.swift
import AppKit

func rgb(_ hex: Int) -> CGColor {
    CGColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
}

func render(_ w: Int, _ h: Int, _ name: String, alpha: Bool, _ draw: (CGContext) -> Void) {
    let info = alpha ? CGImageAlphaInfo.premultipliedLast : CGImageAlphaInfo.noneSkipLast
    let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: info.rawValue)!
    NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: false)
    draw(c)
    let png = NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!
    try! png.write(to: URL(fileURLWithPath: "store-assets/" + name))
}

func emblem(_ c: CGContext) {
    let logo = NSImage(contentsOfFile: "store-assets/logo-source.png")!
    c.draw(logo.cgImage(forProposedRect: nil, context: nil, hints: nil)!, in: CGRect(x: 0, y: 0, width: 512, height: 512))
}

func text(_ s: String, _ size: CGFloat, _ weight: NSFont.Weight, _ color: Int, _ x: CGFloat, _ y: CGFloat) {
    NSAttributedString(string: s, attributes: [.font: NSFont.systemFont(ofSize: size, weight: weight),
        .foregroundColor: NSColor(cgColor: rgb(color))!]).draw(at: NSPoint(x: x, y: y))
}

render(1024, 500, "Banner.png", alpha: false) { c in
    c.setFillColor(rgb(0x150130)); c.fill(CGRect(x: 0, y: 0, width: 1024, height: 500))
    c.saveGState(); c.translateBy(x: 20, y: 30); c.scaleBy(x: 0.86, y: 0.86); emblem(c); c.restoreGState()
    text("Cric Scores", 88, .heavy, 0xFFFFFF, 470, 250)
    text("Score every ball. Share it live.", 32, .medium, 0xD993FF, 476, 190)
}
