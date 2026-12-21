// Draws the app icon from the logo: the arch on black, on the shape macOS gives every app.
import Cocoa
let args = CommandLine.arguments, logo = NSImage(contentsOfFile: args[1])!, folder = args[2]
for (size, name) in [(16, "16x16"), (32, "16x16@2x"), (32, "32x32"), (64, "32x32@2x"), (128, "128x128"), (256, "128x128@2x"), (256, "256x256"), (512, "256x256@2x"), (512, "512x512"), (1024, "512x512@2x")] {
  let s = CGFloat(size), rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep); NSGraphicsContext.current!.imageInterpolation = .high
  let box = NSRect(x: s * 0.0977, y: s * 0.0977, width: s * 0.8046, height: s * 0.8046), shape = NSBezierPath(roundedRect: box, xRadius: s * 0.181, yRadius: s * 0.181)
  NSColor(srgbRed: 0.047, green: 0.047, blue: 0.047, alpha: 1).setFill(); shape.fill()
  // The penguin stands on the lower edge.
  shape.addClip()
  let h = box.height * 0.66, w = h * 0.8; logo.draw(in: NSRect(x: s / 2 - w / 2, y: box.minY, width: w, height: h))
  NSGraphicsContext.restoreGraphicsState()
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(folder)/icon_\(name).png"))
}
