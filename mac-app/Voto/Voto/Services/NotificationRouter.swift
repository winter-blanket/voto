import Foundation
import UserNotifications

/// 알림 delegate 와 카테고리 등록을 한 곳에 모은다.
///
/// `UNUserNotificationCenter` 는 delegate 도 카테고리 목록도 앱에 하나씩만 둔다. 서비스마다
/// 제 카테고리를 `setNotificationCategories` 로 걸면 마지막 호출이 앞의 것을 통째로 지우고,
/// delegate 도 나중에 건 쪽만 남아 앞 서비스의 응답 처리가 조용히 죽는다. 그래서 각 서비스는
/// 여기에 카테고리와 핸들러를 맡기고, 기동은 라우터가 한 번에 한다.
final class NotificationRouter: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationRouter()

    private var categories: [String: UNNotificationCategory] = [:]
    private var handlers: [String: (UNNotificationResponse) -> Void] = [:]
    private var activated = false

    private override init() { super.init() }

    /// 카테고리와 그 응답 핸들러를 맡긴다. `activate()` 뒤에 불러도 곧바로 반영된다.
    func register(_ category: UNNotificationCategory, handler: @escaping (UNNotificationResponse) -> Void) {
        categories[category.identifier] = category
        handlers[category.identifier] = handler
        if activated { pushCategories() }
    }

    /// 권한을 요청하고 delegate 와 카테고리를 건다. 중복 호출은 무시한다(멀티 윈도우 onAppear 대비).
    func activate() {
        guard !activated else { return }
        activated = true

        UNUserNotificationCenter.current().delegate = self
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
        pushCategories()
    }

    private func pushCategories() {
        UNUserNotificationCenter.current().setNotificationCategories(Set(categories.values))
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let id = response.notification.request.content.categoryIdentifier
        guard let handler = handlers[id] else {
            completionHandler()
            return
        }
        // 핸들러가 @Published 상태와 파일을 만지므로 메인에서 돌린다.
        DispatchQueue.main.async {
            handler(response)
            completionHandler()
        }
    }

    /// 앱이 포그라운드일 때도 배너로 띄운다. (Voto 는 상시 떠 있는 작은 창)
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound])
    }
}
