package com.cricketscorer

import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/** Single activity hosting the React Native root view. */
class MainActivity : ReactActivity() {

  /** Must match the name in app.json, which index.js registers. */
  override fun getMainComponentName(): String = "CricketScorer"

  override fun onCreate(savedInstanceState: Bundle?) {
    // Launched with SplashTheme; switch before the content view is created.
    setTheme(R.style.AppTheme)
    // super.onCreate(null) on purpose: react-native-screens requires it.
    super.onCreate(null)
  }

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
