import UIKit
import WebKit

class ViewController: UIViewController, WKNavigationDelegate {
    private var webView: WKWebView!

    override func loadView() {
        let config = WKWebViewConfiguration()

        // 游戏通过 App 内 127.0.0.1 本地 HTTP 服务加载，不再依赖 file:// 权限。

        // 音视频内联播放、不强制用户手势解锁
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

        do {
            try LocalHTTPServer.shared.start()
            guard let indexURL = LocalHTTPServer.shared.serverURL else {
                showFatal("本地 HTTP 服务未返回地址")
                return
            }
            webView.load(URLRequest(url: indexURL))
        } catch {
            showFatal("本地 HTTP 服务启动失败：\(error.localizedDescription)")
        }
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

    override var prefersStatusBarHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .all }
}
