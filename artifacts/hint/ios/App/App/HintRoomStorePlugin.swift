#if DEBUG
import Capacitor
import Foundation
import StoreKit

@objc(HintRoomStorePlugin)
public final class HintRoomStorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HintRoomStorePlugin"
    public let jsName = "HintRoomStore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise)
    ]
    private let productID = "com.mydailyhint.app.test.nightgarden"
    private var updates: Task<Void, Never>?
    @MainActor private var busy = false

    // A declined local test may never produce an entitlement update. This
    // timestamp can only defer a retry. It never grants access to the pack.
    private var pendingKey: String { productID + ".pendingSince" }
    @MainActor private var approvalPending: Bool {
        guard let since = UserDefaults.standard.object(forKey: pendingKey) as? Date else { return false }
        let age = Date().timeIntervalSince(since)
        if age >= 0 && age < 24 * 60 * 60 { return true }
        UserDefaults.standard.removeObject(forKey: pendingKey)
        return false
    }

    override public func load() {
        updates = Task { @MainActor [weak self] in
            for await result in Transaction.updates {
                guard let self, case .verified(let transaction) = result,
                      transaction.productID == self.productID, transaction.productType == .nonConsumable,
                      transaction.environment == .xcode else { continue }
                UserDefaults.standard.removeObject(forKey: self.pendingKey)
                await transaction.finish()
                self.notifyListeners("entitlementsChanged", data: [:])
            }
        }
    }
    deinit { updates?.cancel() }

    private func owned() async -> Bool {
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result, transaction.environment == .xcode,
               transaction.productID == productID, transaction.productType == .nonConsumable,
               transaction.revocationDate == nil { return true }
        }
        return false
    }

    @objc public func status(_ call: CAPPluginCall) { run(call, .status) }
    @objc public func purchase(_ call: CAPPluginCall) { run(call, .purchase) }
    @objc public func restore(_ call: CAPPluginCall) { run(call, .restore) }
    private enum Action { case status, purchase, restore }

    private func run(_ call: CAPPluginCall, _ action: Action) {
        Task { @MainActor in
            guard !busy || action == .status else { call.reject("Busy"); return }
            if action != .status { busy = true }
            defer { if action != .status { busy = false } }
            do {
                // This pilot must not open a purchase sheet outside local StoreKit testing.
                guard case .verified(let app) = try await AppTransaction.shared,
                      app.environment == .xcode else { call.resolve(["available": false]); return }
                if action == .restore { try await AppStore.sync() }
                var hasPack = await owned()
                // A verified entitlement is enough to use the pack offline.
                if hasPack {
                    UserDefaults.standard.removeObject(forKey: pendingKey)
                    call.resolve(["available": true, "owned": true, "price": "", "state": "ready", "alreadyOwned": true])
                    return
                }
                // Restore and revocation depend on entitlements, even during a catalog outage.
                guard let product = try? await Product.products(for: [productID]).first,
                      product.id == productID, product.type == .nonConsumable,
                      !product.displayPrice.isEmpty else {
                    call.resolve(["available": true, "owned": false, "price": "",
                                  "state": "ready", "catalogUnavailable": true, "approvalPending": approvalPending])
                    return
                }
                var state = "ready"
                if action == .purchase && approvalPending {
                    call.resolve(["available": true, "owned": false, "price": product.displayPrice,
                                  "state": "pending", "approvalPending": true])
                    return
                }
                if action == .purchase {
                    switch try await product.purchase() {
                    case .success(.verified(let transaction)):
                        guard transaction.productID == productID, transaction.environment == .xcode,
                              transaction.productType == .nonConsumable, transaction.revocationDate == nil else { call.reject("Unverified purchase"); return }
                        await transaction.finish()
                        hasPack = await owned()
                        if !hasPack { call.reject("Purchase not confirmed"); return }
                    case .pending:
                        state = "pending"
                        UserDefaults.standard.set(Date(), forKey: pendingKey)
                        // The purchase sheet can outlive the room that opened it.
                        notifyListeners("entitlementsChanged", data: [:])
                    case .userCancelled: state = "cancelled"
                    default: call.reject("Unverified purchase"); return
                    }
                }
                call.resolve(["available": true, "owned": hasPack, "price": product.displayPrice,
                              "state": state, "approvalPending": approvalPending])
            } catch { call.reject("Store unavailable") }
        }
    }
}
#endif
