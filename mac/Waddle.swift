// Waddle's window on the Mac: a web view for the screens, a second one for the browser, and Node behind them.
import Cocoa
import WebKit
import Speech
import AVFoundation

final class Stage: NSView { override var isFlipped: Bool { true } }
// A web page never learns where a dropped file is, so the window tells the screens.
final class Screens: WKWebView {
  override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
    let files = (sender.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []).map(\.path)
    let done = super.performDragOperation(sender)
    if !files.isEmpty { callAsyncJavaScript("window.waddle?.drop(files)", arguments: ["files": files], in: nil, in: .page) }
    return done || !files.isEmpty
  }
}
// What you say, written down on this Mac. Sound never leaves it: where the Mac cannot do it alone, there is no dictation.
final class Ear {
  let engine = AVAudioEngine(); var request: SFSpeechAudioBufferRecognitionRequest?, task: SFSpeechRecognitionTask?
  func start(_ say: @escaping (String, Bool) -> Void, _ reply: @escaping (Any?, String?) -> Void) {
    SFSpeechRecognizer.requestAuthorization { may in AVCaptureDevice.requestAccess(for: .audio) { mic in DispatchQueue.main.async {
      guard may == .authorized, mic else { return reply(nil, "Allow the microphone and speech recognition for Waddle in System Settings") }
      guard let r = SFSpeechRecognizer(), r.isAvailable, r.supportsOnDeviceRecognition else { return reply(nil, "This Mac cannot write down your language on its own. Turn on Dictation in System Settings") }
      self.stop()
      let q = SFSpeechAudioBufferRecognitionRequest(); q.requiresOnDeviceRecognition = true; q.shouldReportPartialResults = true; q.addsPunctuation = true
      let input = self.engine.inputNode, format = input.outputFormat(forBus: 0)
      guard format.sampleRate > 0 else { return reply(nil, "No microphone") }
      input.installTap(onBus: 0, bufferSize: 1024, format: format) { b, _ in q.append(b) }
      self.engine.prepare()
      do { try self.engine.start() } catch { input.removeTap(onBus: 0); return reply(nil, error.localizedDescription) }
      self.request = q
      self.task = r.recognitionTask(with: q) { result, error in DispatchQueue.main.async {
        guard self.request === q || result?.isFinal == true else { return }
        if let result { say(result.bestTranscription.formattedString, result.isFinal) }
        if error != nil { self.stop(); say("", true) }
      } }
      reply(true, nil)
    } } }
  }
  func stop() { if request != nil { engine.stop(); engine.inputNode.removeTap(onBus: 0); request?.endAudio(); request = nil; task?.finish(); task = nil } }
}

@main
final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
  static func main() { let app = NSApplication.shared, delegate = App(); app.delegate = delegate; app.setActivationPolicy(.regular); withExtendedLifetime(delegate) { app.run() } }

  // The two backgrounds of docs/design/ARCH.md; which one it is follows the appearance of the app.
  let ground = NSColor(name: nil) { a in let v = (a.bestMatch(from: [.darkAqua, .aqua]) == .aqua ? 245 : 12) / 255.0; return NSColor(srgbRed: v, green: v, blue: v, alpha: 1) }
  func dress(_ theme: String) { NSApp.appearance = theme == "system" ? nil : NSAppearance(named: theme == "light" ? .aqua : .darkAqua) }
  var window: NSWindow!, stage = Stage(), screens: WKWebView!, pages: WKWebView?, ear = Ear(), aiming = false
  var node: Process?, input = Pipe(), origin = "", working = 0, quitting = false, again = false, noot: NSSound?, errors = "", watching: NSKeyValueObservation?

  func applicationDidFinishLaunching(_ note: Notification) {
    dress(UserDefaults.standard.string(forKey: "theme") ?? "dark")
    let setup = WKWebViewConfiguration()
    setup.websiteDataStore = .nonPersistent()
    setup.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "waddle")
    // With WADDLE_DEBUG the page can be inspected, and its errors go to the terminal.
    let debug = ProcessInfo.processInfo.environment["WADDLE_DEBUG"] != nil
    if debug { setup.userContentController.addUserScript(WKUserScript(source: "addEventListener('error', (e) => webkit.messageHandlers.waddle.postMessage({ what: 'log', text: `${e.message} ${e.filename}:${e.lineno}` }), true); addEventListener('unhandledrejection', (e) => webkit.messageHandlers.waddle.postMessage({ what: 'log', text: String(e.reason?.stack ?? e.reason) }))", injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
    screens = Screens(frame: .zero, configuration: setup)
    screens.isInspectable = debug
    screens.navigationDelegate = self; screens.uiDelegate = self
    screens.underPageBackgroundColor = ground
    screens.setValue(false, forKey: "drawsBackground")
    screens.allowsMagnification = false

    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    window.titlebarAppearsTransparent = true; window.titleVisibility = .hidden; window.title = "Waddle"
    window.backgroundColor = ground; window.minSize = NSSize(width: 820, height: 560); window.isReleasedWhenClosed = false; window.delegate = self
    window.tabbingMode = .disallowed
    // An empty toolbar makes the title bar as high as the first row of the screens, so that the three buttons stand in it.
    bar(true)
    stage.wantsLayer = true; stage.frame = window.contentLayoutRect
    window.contentView = stage
    screens.frame = stage.bounds; screens.autoresizingMask = [.width, .height]; stage.addSubview(screens)
    window.center(); window.setFrameAutosaveName("main")
    NSApp.mainMenu = menu()
    #if TEST
    // Stays behind everything and does what the script says.
    window.setFrameAutosaveName(""); window.setFrame(NSRect(x: 100, y: 60, width: 1440, height: 900), display: true); window.orderBack(nil)
    Timer.scheduledTimer(withTimeInterval: 4, repeats: false) { _ in self.screens.callAsyncJavaScript(ProcessInfo.processInfo.environment["WADDLE_SCRIPT"] ?? "", arguments: [:], in: nil, in: .page) { r in
      let frame = self.window.contentView!.superview!, high = frame.bounds.height
      for k in [NSWindow.ButtonType.closeButton, .zoomButton] { if let b = self.window.standardWindowButton(k) { let f = b.convert(b.bounds, to: nil); print("button", f.minX, f.maxX, "middle", high - f.midY) } }
      for x in [120.0, 190, 400] { print("under the pointer at", x, frame.hitTest(NSPoint(x: x, y: high - 26)).map { String(describing: type(of: $0)) } ?? "nothing") }
      print(r); fflush(stdout)
      for (view, name) in [(self.screens, "screens"), (self.pages, "pages")] { view?.takeSnapshot(with: nil) { image, _ in if let t = image?.tiffRepresentation, let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) { try? png.write(to: URL(fileURLWithPath: NSTemporaryDirectory() + "waddle-\(name).png")) } } }
    } }
    #else
    window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
    #endif
    start()
  }

  // Node, with Waddle's code from inside the app.
  func start() {
    // A released app carries its own Node. One built here uses the one on this Mac.
    let places = [Bundle.main.resourcePath.map { $0 + "/node" } ?? "", "/opt/homebrew/bin/node", "/usr/local/bin/node", Bundle.main.object(forInfoDictionaryKey: "WaddleNode") as? String ?? "", NSHomeDirectory() + "/.volta/bin/node"]
    guard let bin = places.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else { return stopped("Waddle needs Node 22 or newer. Install it from nodejs.org or with Homebrew, then open Waddle again.", again: false) }
    let resources = Bundle.main.resourceURL!, p = Process(), out = Pipe(), err = Pipe()
    input = Pipe(); errors = ""
    p.executableURL = URL(fileURLWithPath: bin)
    // Half the memory, for a program that mostly waits for a network.
    p.arguments = ["--optimize-for-size", resources.appendingPathComponent("app/bin/waddle-app.mjs").path]
    p.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser
    var env = ProcessInfo.processInfo.environment
    env["WADDLE_APP"] = "1"; env["WADDLE_HAND"] = resources.appendingPathComponent("waddle-hand").path; env["WADDLE_BUNDLE"] = Bundle.main.bundlePath; env["NODE_OPTIONS"] = nil
    p.environment = env
    p.standardInput = input; p.standardOutput = out; p.standardError = err
    var text = ""
    let sign = "waddle "
    out.fileHandleForReading.readabilityHandler = { [weak self] h in
      let data = h.availableData
      if data.isEmpty { h.readabilityHandler = nil; return }
      text += String(decoding: data, as: UTF8.self)
      guard let line = text.split(separator: "\n").first(where: { $0.hasPrefix(sign + "http://127.0.0.1:") }), text.contains("\n"), let url = URL(string: String(line.dropFirst(sign.count))) else { return }
      h.readabilityHandler = { if $0.availableData.isEmpty { $0.readabilityHandler = nil } }
      DispatchQueue.main.async { self?.origin = "http://127.0.0.1:\(url.port ?? 0)"; self?.screens.load(URLRequest(url: url)) }
    }
    err.fileHandleForReading.readabilityHandler = { [weak self] h in
      let data = h.availableData
      if data.isEmpty { h.readabilityHandler = nil; return }
      let s = String(decoding: data, as: UTF8.self)
      DispatchQueue.main.async { self?.errors = String(((self?.errors ?? "") + s).suffix(1500)) }
    }
    p.terminationHandler = { [weak self] _ in DispatchQueue.main.async { guard let self, self.node === p, !self.quitting else { return }; self.stopped(self.errors.isEmpty ? "The part that talks to the models has stopped." : self.errors, again: true) } }
    do { try p.run(); node = p } catch { stopped(error.localizedDescription, again: true) }
  }
  func stopped(_ why: String, again: Bool) {
    let a = NSAlert(); a.messageText = "Waddle stopped"; a.informativeText = why
    if again { a.addButton(withTitle: "Start again") }
    a.addButton(withTitle: "Quit")
    if a.runModal() == .alertFirstButtonReturn, again { start() } else { quitting = true; NSApp.terminate(nil) }
  }

  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    if working > 0, !quitting {
      let a = NSAlert(); a.messageText = working == 1 ? "An agent is still working" : "\(working) sessions are still working"; a.informativeText = "Quitting stops it. The conversation stays."
      a.addButton(withTitle: "Quit"); a.addButton(withTitle: "Cancel")
      if a.runModal() != .alertFirstButtonReturn { if again { screens.evaluateJavaScript("window.waddle?.stays()") }; again = false; return .terminateCancel }
    }
    quitting = true
    // Opens Waddle again when this one is gone, also if it has just been replaced by a newer one.
    if again { let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh"); p.arguments = ["-c", "while kill -0 \"$1\" 2>/dev/null; do sleep 0.05; done; for n in 1 2 3 4 5 6 7 8 9 10; do open \"$2\" && exit; sleep 0.3; done", "sh", String(ProcessInfo.processInfo.processIdentifier), Bundle.main.bundlePath]; try? p.run() }
    guard let node, node.isRunning else { return .terminateNow }
    // Node ends when its input closes. After four seconds it is ended.
    try? input.fileHandleForWriting.close()
    DispatchQueue.global().async { let end = Date().addingTimeInterval(4); while node.isRunning && Date() < end { usleep(50_000) }; if node.isRunning { kill(node.processIdentifier, SIGKILL) }; DispatchQueue.main.async { sender.reply(toApplicationShouldTerminate: true) } }
    return .terminateLater
  }
  // Closing the window leaves the agents at work. A click in the Dock brings it back.
  func windowShouldClose(_ sender: NSWindow) -> Bool { if working > 0 { sender.orderOut(nil); return false }; NSApp.terminate(nil); return false }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool { window.makeKeyAndOrderFront(nil); return true }
  func windowDidBecomeKey(_ notification: Notification) { NSApp.dockTile.badgeLabel = nil }
  func bar(_ on: Bool) { window.toolbar = on ? NSToolbar() : nil; window.toolbarStyle = .unified; window.titlebarSeparatorStyle = .none }
  // In full screen the three buttons are gone, and the toolbar would be a grey band.
  func windowWillEnterFullScreen(_ n: Notification) { bar(false); screens.evaluateJavaScript("window.waddle?.full(true)") }
  func windowDidExitFullScreen(_ n: Notification) { bar(true); screens.evaluateJavaScript("window.waddle?.full(false)") }
  func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

  // What the screens ask of the window.
  func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage, replyHandler reply: @escaping (Any?, String?) -> Void) {
    if message.webView === pages, message.name == "aim", aiming, let m = message.body as? [String: Any] { reply(nil, nil); return aimed(m) }
    guard message.webView === screens, message.frameInfo.isMainFrame, "\(message.frameInfo.securityOrigin.protocol)://\(message.frameInfo.securityOrigin.host):\(message.frameInfo.securityOrigin.port)" == origin, let m = message.body as? [String: Any], let what = m["what"] as? String else { return reply(nil, "No") }
    switch what {
    case "drag": if let e = NSApp.currentEvent, e.type == .leftMouseDown || e.type == .leftMouseDragged { window.performDrag(with: e) }
    case "zoom": window.performZoom(nil)
    case "theme": let t = m["theme"] as? String ?? "dark"; UserDefaults.standard.set(t, forKey: "theme"); dress(t)
    case "copy": NSPasteboard.general.clearContents(); NSPasteboard.general.setString(m["text"] as? String ?? "", forType: .string)
    case "log": FileHandle.standardError.write(Data("\(m["text"] as? String ?? "")\n".utf8))
    case "restart":
      again = true
      // Not from the main queue: quitting waits for an answer that comes through that same queue, and would wait forever.
      RunLoop.main.perform(inModes: [.common]) { NSApp.terminate(nil) }
    case "busy": working = m["count"] as? Int ?? 0
    case "sound": if let s = m["data"] as? String, s.count < 200_000, let d = Data(base64Encoded: s), let sound = NSSound(data: d) { noot?.stop(); sound.volume = 0.5; noot = sound; sound.play() }
    case "attention": if !NSApp.isActive || !window.isKeyWindow { NSApp.requestUserAttention(.informationalRequest); NSApp.dockTile.badgeLabel = "1" }
    case "folder":
      let p = NSOpenPanel(); p.canChooseDirectories = true; p.canChooseFiles = false; p.canCreateDirectories = true; p.prompt = "Choose"
      return p.beginSheetModal(for: window) { reply($0 == .OK ? p.url?.path : nil, nil) }
    case "pick":
      let p = NSOpenPanel(), kind = m["kind"] as? String; p.canChooseDirectories = kind == "folder"; p.canChooseFiles = kind != "folder"; p.allowsMultipleSelection = true; p.prompt = "Attach"
      if kind == "photos" { p.allowedContentTypes = [.image]; p.directoryURL = FileManager.default.urls(for: .picturesDirectory, in: .userDomainMask).first }
      return p.beginSheetModal(for: window) { reply($0 == .OK ? p.urls.map(\.path) : [], nil) }
    case "dictate":
      if m["on"] as? Bool == true { return ear.start({ [weak self] text, end in self?.screens.callAsyncJavaScript("window.waddle?.heard(text, end)", arguments: ["text": text, "end": end], in: nil, in: .page) }, reply) }
      ear.stop()
    case "web": if hand(m, reply) { return }; web(m)
    default: return reply(nil, "Unknown")
    }
    reply(nil, nil)
  }
  func web(_ m: [String: Any]) {
    let n = { (k: String) in CGFloat((m[k] as? NSNumber)?.doubleValue ?? 0) }
    switch m["do"] as? String {
    case "go":
      guard let s = m["url"] as? String, let url = URL(string: s), ["http", "https"].contains(url.scheme) else { return }
      open()
      pages?.load(URLRequest(url: url))
    case "show": pages?.frame = NSRect(x: n("x"), y: n("y"), width: n("w"), height: n("h")); pages?.isHidden = false
    case "hide": if pages?.isHidden == false { pages?.isHidden = true; window.makeFirstResponder(screens) }
    case "back": pages?.goBack()
    case "forward": pages?.goForward()
    case "reload": pages?.reload()
    case "aim": if let s = m["script"] as? String { aiming = true; pages?.evaluateJavaScript(s, in: nil, in: .world(name: "waddle")) { _ in }; if let p = pages { window.makeFirstResponder(p) } }
    case "rest": aiming = false; pages?.evaluateJavaScript("window.waddleAim?.()", in: nil, in: .world(name: "waddle")) { _ in }
    default: break
    }
  }

  func open() {
    if pages != nil { return }
    // A web view of its own, with no way to call the app.
    let c = WKWebViewConfiguration(); c.userContentController.addScriptMessageHandler(self, contentWorld: .world(name: "waddle"), name: "aim")
    let w = WKWebView(frame: NSRect(x: 0, y: 0, width: 1024, height: 768), configuration: c)
    w.navigationDelegate = self; w.uiDelegate = self; w.allowsBackForwardNavigationGestures = true; w.isInspectable = true; w.isHidden = true
    watching = w.observe(\.url) { [weak self] w, _ in guard let u = w.url?.absoluteString, let json = try? String(data: JSONEncoder().encode(u), encoding: .utf8) else { return }; DispatchQueue.main.async { self?.screens.evaluateJavaScript("window.waddle?.web(\(json))") } }
    stage.addSubview(w); pages = w
  }
  // What the agent does in the page. It answers when it is done.
  func hand(_ m: [String: Any], _ reply: @escaping @MainActor (Any?, String?) -> Void) -> Bool {
    guard let what = m["do"] as? String, ["run", "picture", "settle"].contains(what) else { return false }
    guard let p = pages else { reply(nil, "No page is open"); return true }
    if p.frame.isEmpty { p.frame = NSRect(x: 0, y: 0, width: 1024, height: 768) }
    switch what {
    case "run":
      p.callAsyncJavaScript(m["script"] as? String ?? "", arguments: ["what": m["ask"] ?? NSNull()], in: nil, in: .world(name: "waddle")) { done in
        switch done { case .success(let v): reply(v, nil); case .failure(let e): reply(nil, e.localizedDescription) }
      }
    case "picture":
      p.takeSnapshot(with: nil) { image, _ in
        if let t = image?.tiffRepresentation, let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]), png.count < 6_000_000 { reply(png.base64EncodedString(), nil) } else { reply(nil, nil) }
      }
    default: settle(p, 50, reply)
    }
    return true
  }
  // A page has settled when it no longer loads. It gets 15 seconds.
  func settle(_ p: WKWebView, _ left: Int, _ reply: @escaping @MainActor (Any?, String?) -> Void) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
      if p.isLoading, left > 0 { self?.settle(p, left - 1, reply) } else { reply(nil, nil) }
    }
  }

  // An element you clicked in the page: what it is, and a picture of it.
  func aimed(_ m: [String: Any]) {
    aiming = false; window.makeFirstResponder(screens)
    let tell = { (all: [String: Any]) in self.screens.callAsyncJavaScript("window.waddle?.aimed(found)", arguments: ["found": all], in: nil, in: .page) }
    guard m["off"] == nil, let p = pages else { return tell(["off": true]) }
    let n = { (k: String) in CGFloat((m[k] as? NSNumber)?.doubleValue ?? 0) }, c = WKSnapshotConfiguration(); c.rect = NSRect(x: n("x"), y: n("y"), width: max(1, n("w")), height: max(1, n("h"))).intersection(p.bounds)
    var all = m.filter { $0.value is String }
    if c.rect.isEmpty { return tell(all) }
    p.takeSnapshot(with: c) { image, _ in if let t = image?.tiffRepresentation, let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]), png.count < 6_000_000 { all["picture"] = png.base64EncodedString() }; tell(all) }
  }

  // The app's own view stays on the app's own pages.
  func webView(_ w: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler decide: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
    guard let url = action.request.url else { return decide(.cancel) }
    if w === screens { return decide((url.absoluteString.hasPrefix(origin + "/") || (action.targetFrame?.isMainFrame == false && url.absoluteString.hasPrefix("blob:" + origin + "/"))) && !origin.isEmpty ? .allow : .cancel) }
    decide(["http", "https", "about", "blob", "data"].contains(url.scheme ?? "") ? .allow : .cancel)
  }
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { if w !== screens { w.load(action.request) }; return nil }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError error: Error) {
    if w === screens { FileHandle.standardError.write(Data("\(error)\n".utf8)) }
    guard w !== screens, (error as NSError).code != NSURLErrorCancelled else { return }
    let text = error.localizedDescription.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
    w.loadHTMLString("<meta name=color-scheme content='light dark'><body style='background:light-dark(#f5f5f5,#0c0c0c);color:light-dark(#666,#838383);font:14px system-ui;margin:20px'>\(text)", baseURL: nil)
  }
  func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler done: @escaping @MainActor () -> Void) { let a = NSAlert(); a.messageText = message; a.runModal(); done() }
  func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler done: @escaping @MainActor (Bool) -> Void) { let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel"); done(a.runModal() == .alertFirstButtonReturn) }

  // The menu bar.
  @objc func pick(_ item: NSMenuItem) { window.makeKeyAndOrderFront(nil); screens.evaluateJavaScript("window.waddle?.menu('\(item.representedObject as? String ?? "")')") }
  func menu() -> NSMenu {
    let bar = NSMenu()
    func add(_ title: String, _ items: [NSMenuItem]) { let top = NSMenuItem(), m = NSMenu(title: title); items.forEach(m.addItem); top.submenu = m; bar.addItem(top); if title == "Window" { NSApp.windowsMenu = m }; if title == "Help" { NSApp.helpMenu = m } }
    func own(_ t: String, _ id: String, _ key: String) -> NSMenuItem { let i = NSMenuItem(title: t, action: #selector(pick), keyEquivalent: key); i.target = self; i.representedObject = id; return i }
    func std(_ t: String, _ s: Selector, _ key: String, _ mask: NSEvent.ModifierFlags = .command) -> NSMenuItem { let i = NSMenuItem(title: t, action: s, keyEquivalent: key); i.keyEquivalentModifierMask = mask; return i }
    let line = { NSMenuItem.separator() }
    add("Waddle", [std("About Waddle", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""), line(), own("Settings…", "settings", ","), line(), std("Hide Waddle", #selector(NSApplication.hide(_:)), "h"), std("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), line(), std("Quit Waddle", #selector(NSApplication.terminate(_:)), "q")])
    add("File", [own("New Session", "new", "n"), own("New Session In…", "folder", "o"), line(), std("Close Window", #selector(NSWindow.performClose(_:)), "w")])
    add("Edit", [std("Undo", Selector(("undo:")), "z"), std("Redo", Selector(("redo:")), "z", [.command, .shift]), line(), std("Cut", #selector(NSText.cut(_:)), "x"), std("Copy", #selector(NSText.copy(_:)), "c"), std("Paste", #selector(NSText.paste(_:)), "v"), std("Select All", #selector(NSText.selectAll(_:)), "a")])
    add("View", [own("Search", "find", "k"), own("Right Side", "side", "\\"), line(), std("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
    add("Window", [std("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), std("Zoom", #selector(NSWindow.performZoom(_:)), "")])
    add("Help", [own("Guide for This Screen", "guide", "")])
    return bar
  }
}
