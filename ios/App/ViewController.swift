import UIKit
import WebKit

class ViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private var webView: WKWebView!
    private var schemeHandler: BundleSchemeHandler!
    private var debugLabel: UILabel?
    private var debugLines: [String] = []

    override func loadView() {
        let config = WKWebViewConfiguration()

        schemeHandler = BundleSchemeHandler()
        config.setURLSchemeHandler(schemeHandler, forURLScheme: "rpgmv")

        let script = WKUserScript(
            source: Self.diagnosticScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        config.userContentController.addUserScript(script)
        config.userContentController.add(self, name: "iosBridge")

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
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        webView.frame = view.bounds
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addDebugLabel()

        if let url = URL(string: "rpgmv://localhost/index.html") {
            webView.load(URLRequest(url: url))
        } else {
            showFatal("无法构造本地页面地址")
        }
    }

    private func addDebugLabel() {
        let label = UILabel(frame: CGRect(x: 8, y: view.bounds.height - 130, width: view.bounds.width - 16, height: 120))
        label.autoresizingMask = [.flexibleWidth, .flexibleTopMargin]
        label.backgroundColor = UIColor.black.withAlphaComponent(0.72)
        label.textColor = .white
        label.font = UIFont.systemFont(ofSize: 11)
        label.numberOfLines = 6
        label.textAlignment = .left
        label.lineBreakMode = .byTruncatingTail
        view.addSubview(label)
        debugLabel = label
    }

    private func appendDebug(_ text: String) {
        debugLines.append(text)
        if debugLines.count > 4 {
            debugLines.removeFirst(debugLines.count - 4)
        }
        debugLabel?.text = debugLines.joined(separator: "\n")
    }

    private func showFatal(_ message: String) {
        let label = UILabel(frame: view.bounds)
        label.text = message
        label.textColor = .white
        label.textAlignment = .center
        label.numberOfLines = 0
        label.font = UIFont.systemFont(ofSize: 16)
        view.addSubview(label)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }
        let value = String(describing: body["value"] ?? "")
        appendDebug("[\(type)] \(value)")
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        appendDebug("nav-provisional: \(error.localizedDescription)")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        appendDebug("nav-fail: \(error.localizedDescription)")
    }

    override var prefersStatusBarHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .all }
}

private extension ViewController {
    static let diagnosticScript = """
    (function () {
        function post(type, value) {
            try {
                var msg = {
                    type: type,
                    value: String(value == null ? '' : value).slice(0, 300),
                    href: location.href,
                    t: Date.now()
                };
                if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.iosBridge) {
                    window.webkit.messageHandlers.iosBridge.postMessage(msg);
                }
            } catch (e) {}
        }

        window.addEventListener('error', function (e) {
            post('error', (e.message || '') + ' @ ' + (e.filename || '') + ':' + (e.lineno || ''));
        });

        window.addEventListener('unhandledrejection', function (e) {
            post('rejection', e.reason && (e.reason.message || e.reason));
        });

        var originalConsoleError = console.error.bind(console);
        console.error = function () {
            post('console-error', Array.prototype.map.call(arguments, String).join(' '));
            originalConsoleError.apply(console, arguments);
        };

        var XHR = window.XMLHttpRequest;
        if (XHR) {
            var originalOpen = XHR.prototype.open;
            XHR.prototype.open = function (method, url) {
                this.__url = url;
                return originalOpen.apply(this, arguments);
            };

            var originalSend = XHR.prototype.send;
            XHR.prototype.send = function () {
                this.addEventListener('error', function () { post('xhr-error', this.__url); });
                this.addEventListener('load', function () {
                    if (this.status >= 400) post('xhr-' + this.status, this.__url);
                });
                return originalSend.apply(this, arguments);
            };
        }

        document.addEventListener('error', function (e) {
            var el = e.target;
            if (el && el.tagName) {
                post('resource-error', el.tagName + ' ' + (el.src || el.href || ''));
            }
        }, true);

        setTimeout(function () {
            post('status', 'alive canvas=' + !!document.getElementById('GameCanvas') + ' Graphics=' + (typeof Graphics));
        }, 1500);

        setTimeout(function () {
            var canvas = document.getElementById('GameCanvas');
            var dataLoaded = typeof DataManager !== 'undefined' ? DataManager.isDatabaseLoaded() : 'no-DataManager';
            post('status', 'canvas=' + (canvas ? canvas.width + 'x' + canvas.height : 'none') + ' DataLoaded=' + dataLoaded);
        }, 5000);
    })();
    """
}
