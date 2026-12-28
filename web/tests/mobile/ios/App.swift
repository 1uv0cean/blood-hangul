import UIKit
import WebKit

// Test target only. Observe native input and the page's own highlights. No text injection.
@main
final class App: UIResponder, UIApplicationDelegate, WKScriptMessageHandler {
    var window: UIWindow?
    let report = UILabel()

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let observer = """
        (() => {
          const field = document.getElementById('q')
          if (!field) return
          let inputs = 0, starts = 0, ends = 0, previous = ''
          field.addEventListener('input', e => { if (e.isTrusted) inputs++ })
          field.addEventListener('compositionstart', e => { if (e.isTrusted) starts++ })
          field.addEventListener('compositionend', e => { if (e.isTrusted) ends++ })
          setInterval(() => {
            const row = Array.from(document.querySelectorAll('#hits .text'))
              .find(node => node.textContent === '한글 교실')
            const v = visualViewport, first = document.querySelector('#hits li')
            const onScreen = !!first && field.getBoundingClientRect().top >= v.offsetTop - 1 &&
              first.getBoundingClientRect().bottom <= v.offsetTop + v.height + 1
            const state = JSON.stringify({
              query: field.value, mark: row?.querySelector('mark')?.textContent.trim() || '',
              focus: field === document.activeElement, inputs, starts, ends, onScreen,
              resultDepth: first ? (first.getBoundingClientRect().bottom -
                field.getBoundingClientRect().top) * v.scale : 0,
              version: document.querySelector('.release span')?.textContent
            })
            if (state !== previous) window.webkit.messageHandlers.observation.postMessage(state)
            previous = state
          }, 100)
        })()
        """
        let config = WKWebViewConfiguration()
        let scripts = config.userContentController
        scripts.add(self, name: "observation")
        scripts.addUserScript(WKUserScript(source: observer, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        let web = WKWebView(frame: .zero, configuration: config)
        let controller = UIViewController()
        controller.view.backgroundColor = .white
        report.accessibilityIdentifier = "observation"
        report.text = "Korean two-set   ·   iOS " + UIDevice.current.systemVersion + "   ·   WKWebView"
        report.textAlignment = .center
        report.isAccessibilityElement = true
        report.font = .systemFont(ofSize: 10)
        let bounds = controller.view.safeAreaLayoutGuide
        for view in [report, web] {
            view.translatesAutoresizingMaskIntoConstraints = false
            controller.view.addSubview(view)
        }
        NSLayoutConstraint.activate([
            report.leadingAnchor.constraint(equalTo: bounds.leadingAnchor),
            report.trailingAnchor.constraint(equalTo: bounds.trailingAnchor),
            report.topAnchor.constraint(equalTo: bounds.topAnchor),
            report.heightAnchor.constraint(equalToConstant: 24),
            web.leadingAnchor.constraint(equalTo: bounds.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: bounds.trailingAnchor),
            web.topAnchor.constraint(equalTo: report.bottomAnchor),
            web.bottomAnchor.constraint(equalTo: bounds.bottomAnchor)
        ])
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = controller
        self.window = window
        window.makeKeyAndVisible()
        let url = URL(string: ProcessInfo.processInfo.environment["DEMO_URL"]!)!
        web.load(URLRequest(url: url))
        return true
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let state = message.body as? String else { return }
        report.accessibilityLabel = state
    }
}
