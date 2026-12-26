import Cocoa
import WebKit

final class Relay: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    let worker = Process()
    let input = Pipe()
    let output = Pipe()
    var window: NSWindow!
    var port: Int?
    let smoke = CommandLine.arguments.contains("--relay-smoke-test")
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard smoke else { return }
        verifyUI(webView, remaining: 60)
    }
    func verifyUI(_ view: WKWebView, remaining: Int) {
        let script = """
        document.querySelectorAll('.provider').length === 2 &&
        document.querySelector('#compression')?.value === 'balanced' &&
        document.querySelector('#apps').textContent.includes('/3') &&
        !document.querySelector('dialog').open
        """
        view.evaluateJavaScript(script) { result, _ in
            if result as? Bool == true {
                print("Relay desktop UI ready")
                NSApp.terminate(nil)
            } else if remaining > 0 {
                DispatchQueue.main.asyncAfter(deadline: .now()+0.25) {
                    self.verifyUI(view, remaining: remaining-1)
                }
            } else {
                NSApp.terminate(nil)
            }
        }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let main = menu.addItem(withTitle: "Relay", action: nil, keyEquivalent: "")
        main.submenu = NSMenu()
        main.submenu?.addItem(withTitle: "Выйти из Relay", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu.addItem(withTitle: "Правка", action: nil, keyEquivalent: "")
        edit.submenu = NSMenu(title: "Правка")
        for (name, action, key) in [("Копировать","copy:","c"),("Вставить","paste:","v"),("Вырезать","cut:","x"),("Выбрать всё","selectAll:","a")] {
            edit.submenu?.addItem(withTitle: name, action: Selector(action), keyEquivalent: key)
        }
        NSApp.mainMenu = menu
        let frame = NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1180,height:940)
        let rect = NSRect(x:0,y:0,width:min(frame.width,1180),height:min(frame.height-40,915))
        window = NSWindow(contentRect:rect,styleMask:[.titled,.resizable,.closable,.miniaturizable],backing:.buffered,defer:false)
        window.title="Relay"
        window.isReleasedWhenClosed=false
        let view = WKWebView(frame:rect)
        view.uiDelegate=self
        view.navigationDelegate=self
        window.contentView=view
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        do {
            let root = Bundle.main.resourceURL!
            worker.executableURL=root.appendingPathComponent("runtime/node")
            worker.currentDirectoryURL=root
            worker.arguments=["--no-warnings","app/server.cjs","--desktop"]
            worker.standardInput=input
            worker.standardOutput=output
            try worker.run()
            let line=String(decoding:output.fileHandleForReading.availableData,as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
            guard let url=URL(string:line),url.host=="127.0.0.1" else {throw CocoaError(.fileReadUnknown)}
            port=url.port
            view.load(URLRequest(url:url))
        } catch { if !smoke { NSAlert(error:error).runModal() }; NSApp.terminate(nil) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url=navigationAction.request.url
        decisionHandler(url?.host=="127.0.0.1" && url?.port==port && url?.scheme=="http" ? .allow : .cancel)
    }
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ([URL]?)->Void) {
        let panel=NSOpenPanel()
        panel.allowsMultipleSelection=parameters.allowsMultipleSelection
        completionHandler(panel.runModal() == .OK ? panel.urls : nil)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
    func applicationWillTerminate(_ notification: Notification) {input.fileHandleForWriting.closeFile()}
}
let app=NSApplication.shared
let delegate=Relay()
app.setActivationPolicy(.regular)
app.delegate=delegate
app.run()
