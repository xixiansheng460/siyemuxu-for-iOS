import Foundation
import Network

private enum LocalHTTPServerError: Error, LocalizedError {
    case missingWWW
    case noPort

    var errorDescription: String? {
        switch self {
        case .missingWWW:
            return "缺少 www 资源目录"
        case .noPort:
            return "本地 HTTP 服务未获取到端口"
        }
    }
}

/// 只监听 127.0.0.1 的极简静态文件服务器，用于绕开 WKWebView 对 file:// 本地 XHR 的限制。
final class LocalHTTPServer {
    static let shared = LocalHTTPServer()

    private var listener: NWListener?
    private var activeConnections: [NWConnection] = []
    private let rootURL: URL?
    private(set) var serverURL: URL?

    private init() {
        rootURL = Bundle.main.resourceURL?.appendingPathComponent("www")
    }

    func start() throws {
        guard let rootURL, FileManager.default.isReadableFile(atPath: rootURL.path) else {
            throw LocalHTTPServerError.missingWWW
        }

        let parameters = NWParameters.tcp
        parameters.requiredInterfaceType = .loopback

        let listener = try NWListener(using: parameters, on: 0)
        listener.newConnectionHandler = { [weak self] connection in
            self?.handle(connection)
        }
        listener.stateUpdateHandler = { state in
            if case .failed(let error) = state {
                print("LocalHTTPServer failed: \(error.localizedDescription)")
            }
        }

        self.listener = listener
        listener.start(queue: .main)

        guard let port = listener.port?.rawValue else {
            throw LocalHTTPServerError.noPort
        }
        serverURL = URL(string: "http://127.0.0.1:\(port)/index.html")
    }

    private func handle(_ connection: NWConnection) {
        activeConnections.append(connection)
        connection.start(queue: .main)

        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self else {
                connection.cancel()
                return
            }

            if let error {
                print("LocalHTTPServer receive error: \(error.localizedDescription)")
                connection.cancel()
                return
            }

            guard let data, let request = Self.parseRequest(data) else {
                if !isComplete {
                    print("LocalHTTPServer: 无法解析请求或请求尚不完整")
                }
                connection.cancel()
                return
            }

            self.respond(path: request.path, to: connection)
        }
    }

    private struct HttpRequest {
        let method: String
        let path: String
    }

    private static func parseRequest(_ data: Data) -> HttpRequest? {
        guard let text = String(data: data, encoding: .utf8),
              let requestLine = text.components(separatedBy: "\r\n").first else {
            return nil
        }

        let parts = requestLine.components(separatedBy: .whitespaces)
        guard parts.count >= 2 else { return nil }

        let method = parts[0].uppercased()
        guard method == "GET" || method == "HEAD" else { return nil }

        var path = parts[1]
        if let queryIndex = path.firstIndex(of: "?") {
            path = String(path.prefix(upTo: queryIndex))
        }
        return HttpRequest(method: method, path: path)
    }

    private func fileURL(for path: String) -> URL? {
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

    private func respond(path: String, to connection: NWConnection) {
        guard let fileURL = fileURL(for: path),
              FileManager.default.isReadableFile(atPath: fileURL.path),
              let body = try? Data(contentsOf: fileURL) else {
            let body = ("Not found: \(path)").data(using: .utf8) ?? Data()
            send(status: "404 Not Found", contentType: "text/plain; charset=utf-8", body: body, to: connection)
            return
        }

        send(status: "200 OK", contentType: mimeType(for: fileURL), body: body, to: connection)
    }

    private func send(status: String, contentType: String, body: Data, to connection: NWConnection) {
        var headers = "HTTP/1.1 \(status)\r\n"
        headers += "Content-Type: \(contentType)\r\n"
        headers += "Content-Length: \(body.count)\r\n"
        headers += "Connection: close\r\n"
        headers += "Cache-Control: no-cache\r\n\r\n"

        var payload = Data(headers.utf8)
        payload.append(body)

        connection.send(
            content: payload,
            contentContext: .finalMessage,
            isComplete: true,
            completion: .contentProcessed { [weak self] _ in
                connection.cancel()
                self?.activeConnections.removeAll { $0 === connection }
            }
        )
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
