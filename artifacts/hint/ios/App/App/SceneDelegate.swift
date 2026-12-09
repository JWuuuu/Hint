import UIKit
import Capacitor

// iOS 27 will not launch an app built with its SDK unless it uses the scene life cycle.
// UIKit creates this scene's window from Main.storyboard (UISceneStoryboardFile in
// Info.plist). Its first screen is HintBridgeViewController, so Hint's native plugins
// register exactly as before; this class only hands scene events to Capacitor.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
