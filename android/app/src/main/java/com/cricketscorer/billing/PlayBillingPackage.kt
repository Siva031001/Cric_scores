package com.cricketscorer.billing

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class PlayBillingPackage : ReactPackage {
  @Deprecated("Old architecture package API")
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
      listOf(PlayBillingModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
