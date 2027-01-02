import UserNotifications

final class NotificationService: UNNotificationServiceExtension {
    private let lock = NSLock()
    private var fallback: UNNotificationContent?
    private var handler: ((UNNotificationContent) -> Void)?

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        lock.lock()
        fallback = request.content
        handler = contentHandler
        lock.unlock()

        // Expo puts richContent inside body._richContent. Only use a packaged filename.
        guard let body = request.content.userInfo["body"] as? [String: Any],
              let rich = body["_richContent"] as? [String: Any],
              let image = rich["image"] as? String,
              let url = URL(string: image), url.scheme == "https",
              url.path.range(of: #"^(?:/Woobin96/DAYS/beadf866e0d35da1bb963d55488d438d3ca9484c/public)?/friends-push/v1/[a-z]+\.png$"#, options: .regularExpression) != nil,
              let file = Bundle.main.url(forResource: url.deletingPathExtension().lastPathComponent,
                                         withExtension: "png"),
              let content = request.content.mutableCopy() as? UNMutableNotificationContent
        else { finish(); return }

        // The system can move the attachment. Never give it a file in the signed bundle.
        let copy = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".png")
        do {
            try FileManager.default.copyItem(at: file, to: copy)
            content.attachments = [try UNNotificationAttachment(identifier: "friend", url: copy)]
            finish(content)
        } catch {
            try? FileManager.default.removeItem(at: copy)
            finish()
        }
    }

    override func serviceExtensionTimeWillExpire() { finish() }

    private func finish(_ content: UNNotificationContent? = nil) {
        lock.lock()
        let send = handler
        let result = content ?? fallback
        handler = nil
        fallback = nil
        lock.unlock()
        if let result = result { send?(result) }
    }
}
