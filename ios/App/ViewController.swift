import UIKit
import WebKit

class ViewController: UIViewController, WKNavigationDelegate {
    private var webView: WKWebView!

    override func loadView() {
        let config = WKWebViewConfiguration()

        // 允许 file:// 页面读取同目录资源（data/*.json、图片、音频、视频）
        let prefs = WKPreferences()
        prefs.setValue(true, forKey: "allowFileAccessFromFileURLs")
        prefs.setValue(true, forKey: "allowUniversalAccessFromFileURLs")
        config.preferences = prefs
        config.setValue(true, forKey: "allowFileAccessFromFileURLs")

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

        guard let www = Bundle.main.resourceURL?.appendingPathComponent("www"),
              FileManager.default.fileExists(atPath: www.path),
              let indexURL = URL(string: "index.html", relativeTo: www) else {
            showFatal("缺少 www/index.html 资源")
            return
        }
        webView.loadFileURL(indexURL, allowingReadAccessTo: www)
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
