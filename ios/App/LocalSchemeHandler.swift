import Foundation
import WebKit

private enum LocalSchemeHandlerError: Error {
    case badURL
}

/// 通过 WKURLSchemeHandler 直接从 App Bundle 的 www 目录提供游戏资源。
/// 相比起本地 TCP HTTP 服务，这种方式不依赖端口、回环地址或 ATS，也不会被 WebKit 的本地文件策略拦截。
final class LocalSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "rpgmv"

    private let rootURL: URL?

    override init() {
        rootURL = Bundle.main.resourceURL?.appendingPathComponent("www")
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url,
              url.scheme?.lowercased() == Self.scheme else {
            urlSchemeTask.didFailWithError(LocalSchemeHandlerError.badURL)
            return
        }

        let fileURL = resolve(path: url.path)
        guard let fileURL,
              FileManager.default.isReadableFile(atPath: fileURL.path),
              let body = try? Data(contentsOf: fileURL) else {
            let body = ("Not found: \(url.path)").data(using: .utf8) ?? Data()
            respond(task: urlSchemeTask, url: url, statusCode: 404, contentType: "text/plain; charset=utf-8", body: body)
            return
        }

        respond(task: urlSchemeTask, url: url, statusCode: 200, contentType: mimeType(for: fileURL), body: body)
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // WebKit 取消请求时无需额外清理。
    }

    private func resolve(path: String) -> URL? {
        guard let rootURL else { return nil }

        var decoded = path.removingPercentEncoding ?? path
        decoded = decoded.replacingOccurrences(of: "//", with: "/")
        if decoded.isEmpty || decoded == "/" {
            decoded = "/index.html"
        }

        let relative = decoded.hasPrefix("/") ? String(decoded.dropFirst()) : decoded
        var url = rootURL.appendingPathComponent(relative)
        if url.pathExtension.isEmpty {
            url.appendPathComponent("index.html")
        }

        let standardized = url.standardizedFileURL
        let rootStandardized = rootURL.standardizedFileURL.path
        guard standardized.path.hasPrefix(rootStandardized) else { return nil }
        return standardized
    }

    private func respond(task: WKURLSchemeTask, url: URL, statusCode: Int, contentType: String, body: Data) {
        let headerFields = [
            "Content-Type": contentType,
            "Content-Length": "\(body.count)",
            "Cache-Control": "no-cache"
        ]
        guard let response = HTTPURLResponse(url: url, statusCode: statusCode, httpVersion: "HTTP/1.1", headerFields: headerFields) else {
            task.didFailWithError(LocalSchemeHandlerError.badURL)
            return
        }

        task.didReceive(response)
        task.didReceive(body)
        task.didFinish()
    }

    private func mimeType(for url: URL) -> String {
        switch url.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "application/javascript; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "png": return "image/png"
        case "rpgmvp": return "image/png"
        case "m4a": return "audio/mp4"
        case "mp4": return "video/mp4"
        case "ttf": return "font/ttf"
        case "ico": return "image/x-icon"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
