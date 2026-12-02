import UIKit
import WebKit

class ViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private var webView: WKWebView!
    private let schemeHandler = LocalSchemeHandler()
    private var debugLabel: UILabel?
    private var debugMessages: [String] = []

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(schemeHandler, forURLScheme: LocalSchemeHandler.scheme)

        let userContent = WKUserContentController()
        userContent.add(self, name: "debug")
        let debugScript = WKUserScript(source: """
            window.onerror = function(message, source, lineno, colno, error) {
                window.webkit.messageHandlers.debug.postMessage(
                    'JS Error: ' + message + ' @ ' + source + ':' + lineno + ':' + colno +
                    (error && error.stack ? '\\n' + error.stack : '')
                );
            };
            window.addEventListener('unhandledrejection', function(event) {
                var reason = event && event.reason ? String(event.reason) : 'unknown rejection';
                window.webkit.messageHandlers.debug.postMessage('Promise rejection: ' + reason);
            });
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        userContent.addUserScript(debugScript)
        config.userContentController = userContent

        config.allowsInlineMediaPlayback = true
        config.mediaPlaybackRequiresUserAction = false

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.isOpaque = false
        self.webView = webView
        view = webView

        let label = UILabel()
        label.textColor = UIColor(red: 1, green: 0.8, blue: 0.8, alpha: 1)
        label.backgroundColor = UIColor.black.withAlphaComponent(0.72)
        label.font = UIFont.systemFont(ofSize: 11)
        label.numberOfLines = 0
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
            label.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 8),
            label.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -8)
        ])
        debugLabel = label
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        webView.frame = view.bounds
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]

        appendDebug("正在加载 \(LocalSchemeHandler.scheme)://localhost/index.html")
        guard let indexURL = URL(string: "\(LocalSchemeHandler.scheme)://localhost/index.html") else {
            appendDebug("无法构造本地资源 URL")
            return
        }
        webView.load(URLRequest(url: indexURL))
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        appendDebug("导航失败：\(error.localizedDescription)")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        appendDebug("页面失败：\(error.localizedDescription)")
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        appendDebug(String(describing: message.body))
    }

    private func appendDebug(_ text: String) {
        debugMessages.append(text)
        if debugMessages.count > 10 {
            debugMessages.removeFirst(debugMessages.count - 10)
        }
        debugLabel?.text = debugMessages.joined(separator: "\n")
    }

    override var prefersStatusBarHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .all }
}
