import Foundation
import WebKit

/// 通过 WKURLSchemeHandler 直接从 App Bundle 提供 www 资源。
/// 相比 127.0.0.1 HTTP 服务，它不依赖端口监听、本地网络权限或连接就绪时机。
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let rootURL = Bundle.main.resourceURL?.appendingPathComponent("www")

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            let error = NSError(
                domain: "BundleSchemeHandler",
                code: -1,
                userInfo: [NSLocalizedDescriptionKey: "缺少请求 URL"]
            )
            urlSchemeTask.didFailWithError(error)
            return
        }

        if let fileURL = fileURL(for: url),
           let data = try? Data(contentsOf: fileURL) {
            let headers: [String: String] = [
                "Content-Type": mime(for: fileURL),
                "Content-Length": String(data.count),
                "Cache-Control": "no-cache"
            ]
            let response = HTTPURLResponse(
                url: url,
                statusCode: 200,
                httpHeaderFields: headers
            )!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        } else {
            let response = HTTPURLResponse(
                url: url,
                statusCode: 404,
                httpHeaderFields: nil
            )!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(Data())
            urlSchemeTask.didFinish()
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private func fileURL(for url: URL) -> URL? {
        guard let rootURL else { return nil }

        var path = url.path.removingPercentEncoding ?? url.path
        path = path.replacingOccurrences(of: "//", with: "/")
        if path.isEmpty || path == "/" {
            path = "/index.html"
        }

        var candidate = rootURL.appendingPathComponent(String(path.dropFirst()))
        if candidate.pathExtension.isEmpty {
            candidate.appendPathComponent("index.html")
        }

        let standardized = candidate.standardizedFileURL
        let rootStandardized = rootURL.standardizedFileURL.path
        guard standardized.path.hasPrefix(rootStandardized) else { return nil }
        return standardized
    }

    private func mime(for url: URL) -> String {
        switch url.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "application/javascript; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "png": return "image/png"
        case "rpgmvp", "rpgmvm", "rpgmvo": return "application/octet-stream"
        case "m4a": return "audio/mp4"
        case "mp4": return "video/mp4"
        case "ttf": return "font/ttf"
        case "ico": return "image/x-icon"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
