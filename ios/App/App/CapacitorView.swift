import SwiftUI
import Capacitor
import StoreKit
import UIKit
import UserNotifications

// Capacitor の起動時に Studio の StoreKit 連携を登録する。
final class AtalottoBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AtalottoStudioPlugin())
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AtalottoBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

@objc(AtalottoStudioPlugin)
public class AtalottoStudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AtalottoStudioPlugin"
    public let jsName = "AtalottoStudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "product", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareCSV", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reminderStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setReminders", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncReminders", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openNotificationSettings", returnType: CAPPluginReturnPromise)
    ]
    private let productID = "com.doyle.atalotto.studio.monthly"

    private func active() async -> Bool {
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
               transaction.productID == productID, transaction.revocationDate == nil {
                return true
            }
        }
        return false
    }

    @objc func product(_ call: CAPPluginCall) {
        Task {
            do {
                let products = try await Product.products(for: [productID])
                guard let product = products.first else {
                    call.reject("商品情報を取得できません。")
                    return
                }
                call.resolve(["price": product.displayPrice])
            } catch { call.reject("商品情報を取得できません。") }
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        Task { call.resolve(["active": await active()]) }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        Task {
            do {
                guard let product = try await Product.products(for: [productID]).first else {
                    call.reject("商品情報を取得できません。")
                    return
                }
                switch try await product.purchase() {
                case .success(let verification):
                    guard case .verified(let transaction) = verification else {
                        call.reject("購入を確認できません。")
                        return
                    }
                    await transaction.finish()
                    call.resolve(["active": await active()])
                case .pending, .userCancelled:
                    call.resolve(["active": false])
                @unknown default:
                    call.resolve(["active": false])
                }
            } catch { call.reject("購入を完了できませんでした。") }
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve(["active": await active()])
            } catch { call.reject("購入を復元できませんでした。") }
        }
    }

    @objc func manage(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else {
                call.reject("画面を開けませんでした。")
                return
            }
            do {
                try await AppStore.showManageSubscriptions(in: scene)
                call.resolve()
            } catch { call.reject("画面を開けませんでした。") }
        }
    }

    @objc func shareCSV(_ call: CAPPluginCall) {
        guard let csv = call.getString("csv") else { call.reject("CSV がありません。"); return }
        Task { @MainActor in
            guard let controller = self.bridge?.viewController else {
                call.reject("画面を開けませんでした。")
                return
            }
            do {
                let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                let file = directory.appendingPathComponent("atalotto-records.csv")
                try csv.write(to: file, atomically: true, encoding: .utf8)
                let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
                sheet.popoverPresentationController?.sourceView = controller.view
                sheet.popoverPresentationController?.sourceRect = CGRect(x: controller.view.bounds.midX, y: controller.view.bounds.midY, width: 1, height: 1)
                sheet.completionWithItemsHandler = { _, _, _, _ in
                    try? FileManager.default.removeItem(at: directory)
                }
                controller.present(sheet, animated: true) { call.resolve() }
            } catch { call.reject("CSV を作成できませんでした。") }
        }
    }

    // ログイン通知は端末内で予約する。日付はボーナスと同じ日本時間。
    private let notificationPrefix = "atalotto.daily."
    private let morningKey = "atalotto.reminders.morning"
    private let noonKey = "atalotto.reminders.noon"

    private func reminderSnapshot() async -> [String: Any] {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        let authorization: String
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: authorization = "authorized"
        case .denied: authorization = "denied"
        default: authorization = "notDetermined"
        }
        return [
            "authorization": authorization,
            "morning": UserDefaults.standard.bool(forKey: morningKey),
            "noon": UserDefaults.standard.bool(forKey: noonKey)
        ]
    }

    private func scheduleReminders(lastBonusDate: String) async throws {
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        center.removePendingNotificationRequests(withIdentifiers: pending
            .filter { $0.identifier.hasPrefix(notificationPrefix) }.map { $0.identifier })
        let state = await reminderSnapshot()
        guard state["authorization"] as? String == "authorized" else { return }
        let morning = UserDefaults.standard.bool(forKey: morningKey)
        let noon = UserDefaults.standard.bool(forKey: noonKey)
        guard morning || noon else { return }

        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Asia/Tokyo")!
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        let now = Date()
        let today = calendar.startOfDay(for: now)
        // 最大 62 件。アプリを開くたびに先の予定を更新する。
        for offset in 0...30 {
            guard let day = calendar.date(byAdding: .day, value: offset, to: today) else { continue }
            let date = formatter.string(from: day)
            if date == lastBonusDate { continue }
            for (enabled, kind, hour, minute, title, body) in [
                (morning, "morning", 9, 0, "今日の 5,000 円を GET", "アタロットを開いて、今日の仮想円ボーナスを受け取ろう。"),
                (noon, "noon", 12, 15, "今日のボーナスはまだです", "今日の 5,000 円（仮想円）をアタロットで受け取れます。")
            ] where enabled {
                guard let fire = calendar.date(bySettingHour: hour, minute: minute, second: 0, of: day),
                      fire > now else { continue }
                let content = UNMutableNotificationContent()
                content.title = title
                content.body = body
                content.sound = .default
                var components = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: fire)
                components.timeZone = calendar.timeZone
                let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
                let request = UNNotificationRequest(identifier: notificationPrefix + date + "." + kind,
                                                    content: content, trigger: trigger)
                try await center.add(request)
            }
        }
    }

    @objc func reminderStatus(_ call: CAPPluginCall) {
        Task { call.resolve(await reminderSnapshot()) }
    }

    @objc func setReminders(_ call: CAPPluginCall) {
        let morning = call.getBool("morning") ?? false
        let noon = call.getBool("noon") ?? false
        let date = call.getString("lastBonusDate") ?? ""
        Task {
            do {
                var allowed = true
                if morning || noon {
                    let center = UNUserNotificationCenter.current()
                    let settings = await center.notificationSettings()
                    if settings.authorizationStatus == .notDetermined {
                        allowed = try await center.requestAuthorization(options: [.alert, .sound, .badge])
                    } else {
                        allowed = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
                    }
                }
                UserDefaults.standard.set(allowed && morning, forKey: morningKey)
                UserDefaults.standard.set(allowed && noon, forKey: noonKey)
                try await scheduleReminders(lastBonusDate: date)
                call.resolve(await reminderSnapshot())
            } catch { call.reject("通知設定を更新できませんでした。") }
        }
    }

    @objc func syncReminders(_ call: CAPPluginCall) {
        let date = call.getString("lastBonusDate") ?? ""
        Task {
            do {
                try await scheduleReminders(lastBonusDate: date)
                call.resolve()
            } catch { call.reject("通知を予約できませんでした。") }
        }
    }

    @objc func openNotificationSettings(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let url = URL(string: UIApplication.openSettingsURLString) else {
                call.reject("設定を開けませんでした。")
                return
            }
            let opened = await UIApplication.shared.open(url)
            if opened { call.resolve() } else { call.reject("設定を開けませんでした。") }
        }
    }

}
