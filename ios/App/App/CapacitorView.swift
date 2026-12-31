import SwiftUI
import Capacitor
import StoreKit
import UIKit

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
        CAPPluginMethod(name: "shareCSV", returnType: CAPPluginReturnPromise)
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
}
