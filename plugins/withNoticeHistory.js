const { withMainApplication } = require("expo/config-plugins");
// Expo SDK 58 maps an undetermined runtime permission to denied when
// NotificationManagerCompat.areNotificationsEnabled() is false.
module.exports = (config) =>
  withMainApplication(config, (mod) => {
    const marker = "PackageList(this).packages.apply {";
    const app = mod.modResults;
    if (!app.contents.includes(marker))
      throw Error("Unsupported DAYS MainApplication");
    if (!app.contents.includes("add(NoticeHistoryPackage())")) {
      app.contents =
        app.contents.replace(
          marker,
          marker + "\n          add(NoticeHistoryPackage())",
        ) +
        `
private class NoticeHistoryPackage : ReactPackage {
  override fun createNativeModules(context: com.facebook.react.bridge.ReactApplicationContext):
    List<com.facebook.react.bridge.NativeModule> = listOf(NoticeHistory(context))
  override fun createViewManagers(context: com.facebook.react.bridge.ReactApplicationContext):
    List<com.facebook.react.uimanager.ViewManager<*, *>> = emptyList()
}

class NoticeHistory(context: com.facebook.react.bridge.ReactApplicationContext) :
    com.facebook.react.bridge.ReactContextBaseJavaModule(context) {
  override fun getName() = "DaysNoticeHistory"
  override fun getConstants(): MutableMap<String, Any> {
    val prefs = reactApplicationContext.getSharedPreferences("expo.modules.permissions.asked", 0)
    return mutableMapOf("asked" to prefs.getBoolean("android.permission.POST_NOTIFICATIONS", false))
  }
}
`;
    }
    return mod;
  });
