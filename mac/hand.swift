// The hand of the computer tool: one action, then it ends. Penguin asks before every call.
import Cocoa

func fail(_ why: String) -> Never { FileHandle.standardError.write(Data((why + "\n").utf8)); exit(1) }
let args = Array(CommandLine.arguments.dropFirst())
func needHands() { if !AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary) { fail("macOS does not allow it yet: System Settings, Privacy and Security, Accessibility, Penguin") } }
func post(_ e: CGEvent?) { e?.post(tap: .cghidEventTap); usleep(12_000) }

switch args.first {
case "look":
  guard args.count == 2 else { fail("look needs a file") }
  if !CGPreflightScreenCaptureAccess() { CGRequestScreenCaptureAccess(); fail("macOS does not allow it yet: System Settings, Privacy and Security, Screen Recording, Penguin") }
  let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture"); p.arguments = ["-x", "-m", "-t", "jpg", args[1]]
  do { try p.run() } catch { fail(error.localizedDescription) }
  p.waitUntilExit()
  // One pixel for each point, so that what the model sees is where a click lands.
  let size = CGDisplayBounds(CGMainDisplayID()).size, w = Int(size.width), h = Int(size.height)
  guard let image = NSImage(contentsOfFile: args[1])?.cgImage(forProposedRect: nil, context: nil, hints: nil),
        let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { fail("No picture") }
  c.interpolationQuality = .high; c.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
  guard let small = c.makeImage(), let data = NSBitmapImageRep(cgImage: small).representation(using: .jpeg, properties: [.compressionFactor: 0.7]) else { fail("No picture") }
  do { try data.write(to: URL(fileURLWithPath: args[1])) } catch { fail(error.localizedDescription) }
  print("The main screen, \(w) by \(h) points")
case "click":
  guard args.count == 3, let x = Double(args[1]), let y = Double(args[2]), CGDisplayBounds(CGMainDisplayID()).contains(CGPoint(x: x, y: y)) else { fail("That point is not on the main screen") }
  needHands()
  let at = CGPoint(x: x, y: y)
  for t in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] { post(CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: at, mouseButton: .left)) }
case "type":
  guard args.count == 2 else { fail("type needs a text") }
  needHands()
  for ch in args[1] { let u = Array(String(ch).utf16); for down in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: down); e?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u); post(e) } }
case "key":
  let keys: [String: CGKeyCode] = ["return": 36, "tab": 48, "space": 49, "delete": 51, "escape": 53, "left": 123, "right": 124, "down": 125, "up": 126]
  guard args.count == 2, let code = keys[args[1]] else { fail("No such key") }
  needHands()
  for down in [true, false] { post(CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down)) }
case "open":
  guard args.count == 2, !args[1].isEmpty, !args[1].contains("/") else { fail("open needs the name of an app") }
  let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/open"); p.arguments = ["-a", args[1]]
  do { try p.run() } catch { fail(error.localizedDescription) }
  p.waitUntilExit(); if p.terminationStatus != 0 { fail("There is no app with that name") }
default: fail("look, click, type, key or open")
}
