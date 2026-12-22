import SwiftUI
import WebKit
import UIKit

@main
struct KoloneApp: App {
    var body: some Scene {
        WindowGroup {
            if let host = Bundle.main.object(forInfoDictionaryKey: "KoloneHost") as? String,
               host.hasSuffix(".chatgpt.site"),
               let url = URL(string: "https://" + host + "/"), url.host == host {
                LibraryView(home: url)
            } else {
                Text("Set KOLONE_HOST in the build settings.")
            }
        }
    }
}

struct LibraryView: UIViewControllerRepresentable {
    let home: URL
    func makeUIViewController(context: Context) -> LibraryController {
        let controller = LibraryController()
        controller.home = home
        return controller
    }
    func updateUIViewController(_ controller: LibraryController, context: Context) {}
}

final class LibraryController: UIViewController, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    var home: URL!
    private var web: WKWebView!
    private var downloads = [ObjectIdentifier: URL]()
    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "feedback")
        web = WKWebView(frame: .zero, configuration: config)
        view.backgroundColor = .systemBackground
        web.navigationDelegate = self
        web.uiDelegate = self
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo: area.topAnchor),
          web.bottomAnchor.constraint(equalTo: area.bottomAnchor),
          web.leadingAnchor.constraint(equalTo: area.leadingAnchor),
          web.trailingAnchor.constraint(equalTo: area.trailingAnchor)])
        web.load(URLRequest(url: home))
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == home.host,
              message.frameInfo.securityOrigin.protocol == "https" else { return }
        UISelectionFeedbackGenerator().selectionChanged()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload && url.scheme == "blob" && webView.url?.host == home.host {
            decisionHandler(.download)
        } else if url.scheme == "https", let host = url.host,
                  host == home.host || host == "chatgpt.com" || host.hasSuffix(".openai.com") {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated && url.scheme == "https" { UIApplication.shared.open(url) }
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "KOLONE", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Continue", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("Kolone-" + UUID().uuidString + ".json")
        downloads[ObjectIdentifier(download)] = url
        completionHandler(url)
    }
    func downloadDidFinish(_ download: WKDownload) {
        guard let url = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        share.completionWithItemsHandler = { _,_,_,_ in try? FileManager.default.removeItem(at: url) }
        present(share, animated: true)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        let alert = UIAlertController(title: "Couldn’t open KOLONE", message: "Check your connection.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak self] _ in
            guard let self else { return }
            self.web.load(URLRequest(url: self.home))
        })
        present(alert, animated: true)
    }
}
