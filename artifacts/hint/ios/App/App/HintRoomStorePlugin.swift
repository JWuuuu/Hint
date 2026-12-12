#if DEBUG
import Capacitor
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

    override public func load() {
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self, case .verified(let transaction) = result,
                      transaction.productID == self.productID, transaction.productType == .nonConsumable,
                      transaction.environment == .xcode else { continue }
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
                    call.resolve(["available": true, "owned": true, "price": "", "state": "ready", "alreadyOwned": true])
                    return
                }
                // Restore and revocation depend on entitlements, even during a catalog outage.
                guard let product = try? await Product.products(for: [productID]).first,
                      product.id == productID, product.type == .nonConsumable,
                      !product.displayPrice.isEmpty else {
                    call.resolve(["available": true, "owned": false, "price": "",
                                  "state": "ready", "catalogUnavailable": true])
                    return
                }
                var state = "ready"
                if action == .purchase {
                    switch try await product.purchase() {
                    case .success(.verified(let transaction)):
                        guard transaction.productID == productID, transaction.environment == .xcode,
                              transaction.productType == .nonConsumable, transaction.revocationDate == nil else { call.reject("Unverified purchase"); return }
                        await transaction.finish()
                        hasPack = await owned()
                        if !hasPack { call.reject("Purchase not confirmed"); return }
                    case .pending: state = "pending"
                    case .userCancelled: state = "cancelled"
                    default: call.reject("Unverified purchase"); return
                    }
                }
                call.resolve(["available": true, "owned": hasPack, "price": product.displayPrice, "state": state])
            } catch { call.reject("Store unavailable") }
        }
    }
}
#endif
