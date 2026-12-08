import Foundation
import Combine
import UserNotifications

/// 타이머가 놓인 자리. 남은 시간은 값으로 들지 않고 `endsAt` 에서 계산한다 —
/// 맥이 잠들었다 깨어나도 벽시계 기준이라 저절로 맞는다.
enum PomodoroState: Equatable {
    case idle
    case focusing(start: Date, endsAt: Date)
    /// 집중을 잠시 멈췄다. 남은 시간만 들고, 다시 시작하면 지금부터 그만큼 집중한다.
    case paused(remaining: TimeInterval)
    /// 정한 집중 시간이 다 찼는데 휴식을 아직 시작하지 않았다. 집중이 이어지는 것으로 보고
    /// `plannedEnd` 부터 넘긴 시간을 센다. 집중 행은 휴식을 시작하거나 끝낼 때 마감한다.
    case overtime(start: Date, plannedEnd: Date)
    case resting(start: Date, endsAt: Date)
    /// 정한 휴식 시간이 다 찼는데 아직 휴식을 끝내지 않았다. 휴식이 이어지는 것으로 보고
    /// `plannedEnd` 부터 넘긴 시간을 센다. 휴식 행은 휴식을 끝내거나 집중을 시작할 때 마감한다.
    case restOvertime(start: Date, plannedEnd: Date)
}

/// 뽀모도로 상태 기계. 앱에 하나만 두고 메뉴바가 본다.
///
/// idle ─25/50분─▶ focusing ─만료─▶ overtime ─휴식 시작(알림·메뉴)─▶ resting(10분) ─만료─▶ restOvertime ─휴식 끝내기─▶ idle
///                     ⇅ 일시 정지 / 다시 시작
///                   paused
///
/// 집중이 다 차면 휴식을 저절로 시작하지 않고 알림으로 묻는다. 고르지 않으면 집중이 이어지는
/// 것으로 보고 넘긴 시간을 센다(overtime). 휴식을 시작하는 순간 집중 행을 그 시각으로 마감한다.
/// 휴식도 같다 — 다 차면 알림만 보내고, 손으로 끝내거나 집중을 시작할 때까지 넘긴 시간을 센다
/// (restOvertime).
///
/// 일시 정지는 그 집중 행을 그 시각으로 마감하고, 다시 시작하면 새 집중 행을 연다.
/// 자리를 비운 시간은 어느 행에도 들어가지 않아 행 사이 빈 시간으로 남는다.
///
/// 집중·휴식 구간은 시작하는 순간 데일리 노트 `# 오늘 집중` 에 열린 행으로 적히고, 끝날 때 채워진다
/// (규격은 `voto/claude-plugin/skills/voto-notes/SKILL.md` 의 `# 오늘 집중` 기록). 계산은 `PomodoroLogic`·`FocusSection` 에 있고 여기는 상태 전이,
/// 1초 틱, 파일 쓰기, 알림만 맡는다.
final class PomodoroService: ObservableObject {
    static let activeSessionKey = "pomodoro.active"
    static let focusDoneCategoryId = "VOTO_POMODORO_FOCUS_DONE"
    static let startRestActionId = "VOTO_POMODORO_START_REST"
    static let keepFocusActionId = "VOTO_POMODORO_KEEP_FOCUS"
    /// 집중 끝 알림은 하나만 둔다. 메뉴로 휴식을 시작하면 이 알림을 알림 센터에서 걷는다.
    static let focusDoneNotificationId = "voto.pomodoro.focus-done"

    @Published private(set) var state: PomodoroState = .idle
    /// 1초마다 갱신되는 남은 시간. 메뉴바가 이 값을 본다. `overtime` 에서는 음수(넘긴 시간)다.
    @Published private(set) var remaining: TimeInterval = 0

    private let vault: VaultService
    private let defaults: UserDefaults
    private var ticker: Timer?
    private var paneWatch: AnyCancellable?
    private var started = false

    /// 이번 집중 동안 pane 에 한 번이라도 올라온 할 일. 집중이 끝나면 그 행에 적힌다.
    private var focusTodos: [String] = []

    init(
        vault: VaultService,
        defaults: UserDefaults = .standard
    ) {
        self.vault = vault
        self.defaults = defaults
    }

    deinit {
        ticker?.invalidate()
    }

    /// 앱 최초 표시 시 1회만 호출. 중복 호출은 무시한다(멀티 윈도우 onAppear 대비).
    func start() {
        guard !started else { return }
        started = true
        registerFocusDoneCategory()
        NotificationRouter.shared.activate()

        // VaultService 가 2초마다 노트를 다시 읽는다. 집중 중이면 그때마다 pane 할 일을 모은다.
        paneWatch = vault.$paneItems.sink { [weak self] items in
            self?.collect(items)
        }
        restore()
    }

    // MARK: - 조작

    /// 집중을 시작한다. 휴식 중이면 휴식을 지금 시각까지로 끊고 넘어간다.
    func startFocus(_ length: FocusLength) {
        let now = Date()
        closeCurrent(at: now)

        focusTodos = []
        let endsAt = now.addingTimeInterval(length.seconds)
        enter(.focusing(start: now, endsAt: endsAt))
        collect(vault.paneItems)
        write(open: .focus, start: now)
    }

    /// 집중을 잠시 멈춘다. 지금까지의 집중은 한 행으로 마감하고 남은 시간만 들고 있는다.
    func pause() {
        guard case .focusing(_, let endsAt) = state else { return }
        let now = Date()
        let left = endsAt.timeIntervalSince(now)
        guard left > 0 else { return }
        closeCurrent(at: now)
        enter(.paused(remaining: left))
    }

    /// 멈춘 집중을 남은 시간만큼 이어 간다. 새 행으로 열린다.
    func resume() {
        guard case .paused(let left) = state else { return }
        let now = Date()
        focusTodos = []
        enter(.focusing(start: now, endsAt: now.addingTimeInterval(left)))
        collect(vault.paneItems)
        write(open: .focus, start: now)
    }

    /// 집중을 마감하고 휴식을 지금부터 시작한다. 정한 시간을 넘겨 집중하던 중(overtime)에
    /// 알림 버튼이나 메뉴에서 부른다. 집중 행은 넘긴 시간까지 포함해 지금 시각으로 끝난다.
    func startRest() {
        switch state {
        case .focusing, .overtime: break
        default: return
        }
        let now = Date()
        closeCurrent(at: now)
        enter(.resting(start: now, endsAt: now.addingTimeInterval(PomodoroLogic.restSeconds)))
        write(open: .rest, start: now)
    }

    /// 집중이나 휴식을 손으로 끝낸다. 손으로 끝낸 집중 뒤에는 휴식을 붙이지 않는다.
    func stop() {
        closeCurrent(at: Date())
        enter(.idle)
    }

    // MARK: - 상태 전이

    private func enter(_ next: PomodoroState) {
        state = next

        switch next {
        case .idle:
            remaining = 0
            focusTodos = []
            defaults.removeObject(forKey: Self.activeSessionKey)
            stopTicking()
        case .paused(let left):
            remaining = left
            focusTodos = []
            persist()
            stopTicking()
        case .focusing(_, let endsAt), .resting(_, let endsAt), .overtime(_, let endsAt), .restOvertime(_, let endsAt):
            remaining = endsAt.timeIntervalSince(Date())
            persist()
            startTicking()
        }
        if case .overtime = next { return }
        // 넘긴 시간을 세는 동안이 아니면 집중 끝 알림은 더 고를 게 없다.
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [Self.focusDoneNotificationId])
    }

    /// 지금 도는 구간을 `end` 로 마감한다. 1분도 안 됐으면 오조작으로 보고 행을 지운다.
    private func closeCurrent(at end: Date) {
        switch state {
        case .idle, .paused:
            // 멈출 때 이미 마감했다.
            return
        case .focusing(let start, _), .overtime(let start, _):
            if end.timeIntervalSince(start) >= PomodoroLogic.minimumRecordedSeconds {
                write(closed: .focus, start: start, end: end, todos: focusTodos)
            } else {
                discard(.focus, start: start)
            }
        case .resting(let start, _), .restOvertime(let start, _):
            if end.timeIntervalSince(start) >= PomodoroLogic.minimumRecordedSeconds {
                write(closed: .rest, start: start, end: end, todos: [])
            } else {
                discard(.rest, start: start)
            }
        }
    }

    private func startTicking() {
        guard ticker == nil else { return }
        let timer = Timer(timeInterval: 1.0, repeats: true) { [weak self] _ in self?.tick() }
        // 메뉴가 열려 있는 동안(이벤트 추적 모드)에도 숫자가 멈추지 않게 common 모드에 건다.
        RunLoop.main.add(timer, forMode: .common)
        ticker = timer
    }

    private func stopTicking() {
        ticker?.invalidate()
        ticker = nil
    }

    private func tick() {
        let now = Date()
        switch state {
        case .idle, .paused:
            stopTicking()
        case .focusing(let start, let endsAt):
            remaining = endsAt.timeIntervalSince(now)
            if remaining <= 0 { finishFocus(start: start, end: endsAt) }
        case .overtime(_, let plannedEnd):
            remaining = plannedEnd.timeIntervalSince(now)
        case .resting(let start, let endsAt):
            remaining = endsAt.timeIntervalSince(now)
            if remaining <= 0 { finishRest(start: start, end: endsAt) }
        case .restOvertime(_, let plannedEnd):
            remaining = plannedEnd.timeIntervalSince(now)
        }
    }

    /// 집중이 끝까지 찼다. 휴식을 저절로 시작하지 않고 알림으로 묻는다.
    ///
    /// 고를 때까지는 집중이 이어지는 것으로 보고 넘긴 시간을 센다. 집중 행은 열린 채로 두고,
    /// 휴식을 시작하거나 집중을 끝낼 때 그 시각으로 마감한다.
    private func finishFocus(start: Date, end: Date) {
        enter(.overtime(start: start, plannedEnd: end))
        notifyFocusDone(start: start, end: end)
    }

    /// 휴식이 끝까지 찼다. 알림만 보내고 휴식은 이어 간다 — 손으로 끝내거나 집중을 시작할 때
    /// 그 시각으로 휴식 행을 마감한다.
    private func finishRest(start: Date, end: Date) {
        enter(.restOvertime(start: start, plannedEnd: end))
        notify("☕ \(PomodoroLogic.restMinutes)분 휴식 끝! 다시 집중할 준비가 되면 메뉴에서 시작해요.")
    }

    // MARK: - 할 일 모으기

    private func collect(_ items: [PaneItem]) {
        let start: Date
        switch state {
        case .focusing(let s, _), .overtime(let s, _): start = s
        default: return
        }
        let merged = PomodoroLogic.mergeTitles(focusTodos, with: items)
        guard merged != focusTodos else { return }
        focusTodos = merged
        persist()
        // 열린 행에도 바로 적어 둔다. 앱이 죽어도 그때까지 붙잡던 일은 노트에 남는다.
        write(open: .focus, start: start)
    }

    // MARK: - 기록

    private func write(open kind: FocusSection.Kind, start: Date) {
        let todos = kind == .focus ? PomodoroLogic.renderTodos(focusTodos) : ""
        upsert(FocusSection.Row(range: PomodoroLogic.openRangeLabel(start: start), kind: kind, length: "", todos: todos),
               day: start)
    }

    private func write(closed kind: FocusSection.Kind, start: Date, end: Date, todos: [String]) {
        upsert(FocusSection.Row(
            range: PomodoroLogic.rangeLabel(start: start, end: end),
            kind: kind,
            length: PomodoroLogic.durationLabel(start: start, end: end),
            todos: PomodoroLogic.renderTodos(todos)
        ), day: start)
    }

    private func discard(_ kind: FocusSection.Kind, start: Date) {
        let key = FocusSection.Row.key(start: PomodoroLogic.clockLabel(start), kind: kind)
        edit(day: start) { FocusSection.remove(key: key, in: $0) }
    }

    private func upsert(_ row: FocusSection.Row, day: Date) {
        edit(day: day) { FocusSection.upsert(row, in: $0) }
    }

    /// 노트가 없으면 만들지 않고 넘어간다 — 노트 생성은 `start-today` 루틴의 몫이다.
    /// 노트는 구간 시작 시각이 속한 논리적 날짜(새벽 5시 경계)로 고른다.
    private func edit(day: Date, _ transform: (String) -> String) {
        guard let path = dailyNotePath(for: day),
              let content = try? String(contentsOfFile: path, encoding: .utf8) else { return }

        let updated = transform(content)
        guard updated != content else { return }
        try? updated.write(toFile: path, atomically: true, encoding: .utf8)
    }

    /// 기록 폴더는 `VaultService` 가 설정에서 읽어 둔 값을 그때그때 본다 — 폴더를 바꾸면 다음 쓰기부터 따라간다.
    private func dailyNotePath(for date: Date) -> String? {
        guard let vaultPath = vault.vaultPath else { return nil }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        let day = formatter.string(from: LogicalDay.now(date))
        return "\(vaultPath)/daily/\(String(day.prefix(7)))/\(day).md"
    }

    // MARK: - 지속성

    private struct Persisted: Codable {
        enum Kind: String, Codable { case focus, rest, paused, overtime, restOvertime }
        let kind: Kind
        let start: Date
        let endsAt: Date
        let todos: [String]
        /// `paused` 일 때만. 멈춘 동안은 시각이 아니라 남은 시간이 기준이다.
        var remaining: TimeInterval?
    }

    private func persist() {
        let saved: Persisted
        switch state {
        case .idle: return
        case .paused(let left):
            let now = Date()
            saved = Persisted(kind: .paused, start: now, endsAt: now, todos: [], remaining: left)
        case .focusing(let start, let endsAt):
            saved = Persisted(kind: .focus, start: start, endsAt: endsAt, todos: focusTodos)
        case .overtime(let start, let plannedEnd):
            saved = Persisted(kind: .overtime, start: start, endsAt: plannedEnd, todos: focusTodos)
        case .resting(let start, let endsAt):
            saved = Persisted(kind: .rest, start: start, endsAt: endsAt, todos: [])
        case .restOvertime(let start, let plannedEnd):
            saved = Persisted(kind: .restOvertime, start: start, endsAt: plannedEnd, todos: [])
        }
        guard let data = try? JSONEncoder().encode(saved) else { return }
        defaults.set(data, forKey: Self.activeSessionKey)
    }

    /// 앱을 다시 켜면 진행 중이던 구간을 그대로 잇는다. 꺼져 있는 동안 집중이 다 찼으면
    /// 첫 틱이 넘긴 시간 세기로 넘기고 알림을 보낸다. 휴식도 같다.
    private func restore() {
        guard let data = defaults.data(forKey: Self.activeSessionKey),
              let saved = try? JSONDecoder().decode(Persisted.self, from: data) else { return }

        switch saved.kind {
        case .focus:
            focusTodos = saved.todos
            enter(.focusing(start: saved.start, endsAt: saved.endsAt))
        case .overtime:
            // 이미 알림을 보낸 뒤라 다시 묻지 않는다. 메뉴에서 휴식을 시작할 수 있다.
            focusTodos = saved.todos
            enter(.overtime(start: saved.start, plannedEnd: saved.endsAt))
        case .rest:
            enter(.resting(start: saved.start, endsAt: saved.endsAt))
        case .restOvertime:
            enter(.restOvertime(start: saved.start, plannedEnd: saved.endsAt))
        case .paused:
            // 멈춘 채로 앱을 껐다 켜도 남은 시간 그대로 기다린다.
            enter(.paused(remaining: saved.remaining ?? 0))
            return
        }
        tick()
    }

    // MARK: - 알림

    /// 집중 끝 알림에 `쉬는 시간 시작`·`계속 집중` 버튼을 단다. 카테고리는 라우터에 맡긴다
    /// (`setNotificationCategories` 를 직접 부르면 다른 서비스의 카테고리가 지워진다).
    private func registerFocusDoneCategory() {
        let startRest = UNNotificationAction(
            identifier: Self.startRestActionId,
            title: "쉬는 시간 시작",
            options: []
        )
        let keepFocus = UNNotificationAction(
            identifier: Self.keepFocusActionId,
            title: "계속 집중",
            options: []
        )
        let category = UNNotificationCategory(
            identifier: Self.focusDoneCategoryId,
            actions: [startRest, keepFocus],
            intentIdentifiers: [],
            options: []
        )
        NotificationRouter.shared.register(category) { [weak self] response in
            self?.handleFocusDoneResponse(response)
        }
    }

    /// `쉬는 시간 시작` 만 상태를 바꾼다. `계속 집중`·알림 닫기·본문 누르기는 넘긴 시간을 그대로 센다.
    /// 알림을 보낸 그 집중이 아직 넘긴 시간을 세는 중일 때만 반응한다 — 메뉴로 이미 휴식을 시작했거나
    /// 새 집중을 연 뒤 옛 알림을 누르면 무시한다.
    private func handleFocusDoneResponse(_ response: UNNotificationResponse) {
        guard response.actionIdentifier == Self.startRestActionId else { return }
        guard case .overtime(let start, _) = state,
              let sent = response.notification.request.content.userInfo["focusStart"] as? TimeInterval,
              abs(sent - start.timeIntervalSince1970) < 1 else { return }
        startRest()
    }

    private func notifyFocusDone(start: Date, end: Date) {
        let content = UNMutableNotificationContent()
        content.title = "🍅 \(PomodoroLogic.durationLabel(start: start, end: end)) 집중 끝!"
        content.body = "\(PomodoroLogic.restMinutes)분 쉴까요? 쉬지 않으면 넘긴 시간을 이어서 셀게요."
        content.sound = .default
        content.categoryIdentifier = Self.focusDoneCategoryId
        content.userInfo = ["focusStart": start.timeIntervalSince1970]
        let request = UNNotificationRequest(identifier: Self.focusDoneNotificationId, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request)
    }

    private func notify(_ body: String) {
        let content = UNMutableNotificationContent()
        content.body = body
        content.sound = .default
        let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request)
    }
}
