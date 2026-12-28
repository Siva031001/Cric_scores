// Draws the Play Store icon (512x512) and feature graphic (1024x500).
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

func background(_ c: CGContext, _ w: CGFloat, _ h: CGFloat) {
    let g = CGGradient(colorsSpace: nil, colors: [rgb(0x2A1E5C), rgb(0x0B0A17)] as CFArray, locations: [0, 1])!
    c.drawLinearGradient(g, start: CGPoint(x: 0, y: h), end: CGPoint(x: w, y: 0), options: [])
}

/// Three stumps with bails and a red ball, drawn inside a 512x512 box.
func emblem(_ c: CGContext) {
    c.setFillColor(rgb(0xFFC94A))
    for x in [136, 236, 336] {
        c.addPath(CGPath(roundedRect: CGRect(x: x, y: 88, width: 40, height: 292), cornerWidth: 20, cornerHeight: 20, transform: nil))
    }
    for x in [140, 262] {
        c.addPath(CGPath(roundedRect: CGRect(x: x, y: 392, width: 110, height: 28), cornerWidth: 14, cornerHeight: 14, transform: nil))
    }
    c.fillPath()

    let ball = CGRect(x: 232, y: 72, width: 208, height: 208)
    c.setFillColor(rgb(0x0B0A17)); c.fillEllipse(in: ball.insetBy(dx: -14, dy: -14))
    c.setFillColor(rgb(0xE8354F)); c.fillEllipse(in: ball)
    c.saveGState()
    c.addEllipse(in: ball); c.clip()
    c.translateBy(x: ball.midX, y: ball.midY); c.rotate(by: -.pi / 4)
    c.setStrokeColor(rgb(0xFFF3E0))
    for x in [-18, 18] {
        c.setLineWidth(6); c.move(to: CGPoint(x: x, y: -110)); c.addLine(to: CGPoint(x: x, y: 110)); c.strokePath()
    }
    c.setLineWidth(14); c.setLineDash(phase: 0, lengths: [5, 13])
    c.move(to: CGPoint(x: 0, y: -110)); c.addLine(to: CGPoint(x: 0, y: 110)); c.strokePath()
    c.restoreGState()
}

func text(_ s: String, _ size: CGFloat, _ weight: NSFont.Weight, _ color: Int, _ x: CGFloat, _ y: CGFloat) {
    NSAttributedString(string: s, attributes: [.font: NSFont.systemFont(ofSize: size, weight: weight),
        .foregroundColor: NSColor(cgColor: rgb(color))!]).draw(at: NSPoint(x: x, y: y))
}

render(512, 512, "icon-512.png", alpha: true) { c in
    background(c, 512, 512)
    emblem(c)
}

render(1024, 500, "feature-1024x500.png", alpha: false) { c in
    background(c, 1024, 500)
    c.saveGState(); c.translateBy(x: 40, y: 40); c.scaleBy(x: 0.82, y: 0.82); emblem(c); c.restoreGState()
    text("Cric Scores", 88, .heavy, 0xFFFFFF, 470, 250)
    text("Score every ball. Share it live.", 32, .medium, 0xC9BCFF, 476, 190)
}
