package com.cricketscorer.billing

import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.cricketscorer.BuildConfig
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap

/**
 * Thin bridge to Google Play Billing for one-time products. It only opens Google's sheet and
 * hands back tokens; the server decides whether a plan is unlocked, and consumes the purchase.
 */
class PlayBillingModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "PlayBilling"

  /** "razorpay", "play" or "choice"; set at build time with -PbillingMode. */
  override fun getConstants(): Map<String, Any> = mapOf("mode" to BuildConfig.BILLING_MODE)

  private var client: BillingClient? = null
  private val waiting = mutableListOf<Pair<Promise, (BillingClient) -> Unit>>()
  private var connecting = false
  private var purchasePromise: Promise? = null

  private fun newClient(): BillingClient {
    val builder = BillingClient.newBuilder(reactApplicationContext)
        .setListener { result, purchases -> onPurchases(result, purchases) }
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .enableAutoServiceReconnection()
    if (BuildConfig.BILLING_MODE == "choice") {
      builder.enableUserChoiceBilling { details ->
        finishPurchase(result("alternative").apply { putString("externalTransactionToken", details.externalTransactionToken) })
      }
    }
    return builder.build()
  }

  @Synchronized
  private fun withClient(promise: Promise, action: (BillingClient) -> Unit) {
    val current = client ?: newClient().also { client = it }
    if (current.isReady) {
      action(current)
      return
    }
    waiting.add(promise to action)
    if (connecting) return
    connecting = true
    current.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(setup: BillingResult) {
        for ((p, a) in drain()) {
          if (setup.responseCode == BillingClient.BillingResponseCode.OK) a(current) else reject(p, setup)
        }
      }

      override fun onBillingServiceDisconnected() {
        for ((p, _) in drain()) p.reject("billing", "Google Play is not available. Please try again.")
      }
    })
  }

  @Synchronized
  private fun drain(): List<Pair<Promise, (BillingClient) -> Unit>> {
    connecting = false
    return waiting.toList().also { waiting.clear() }
  }

  private fun result(status: String): WritableMap = Arguments.createMap().apply { putString("status", status) }

  private fun purchaseMap(p: Purchase): WritableMap =
      result(if (p.purchaseState == Purchase.PurchaseState.PURCHASED) "purchased" else "pending").apply {
        putString("productId", p.products.firstOrNull())
        putString("purchaseToken", p.purchaseToken)
      }

  private fun reject(promise: Promise, r: BillingResult) =
      promise.reject("billing", "Google Play could not complete this (code ${r.responseCode}).")

  @Synchronized
  private fun takePurchasePromise(): Promise? = purchasePromise.also { purchasePromise = null }

  private fun finishPurchase(value: WritableMap) {
    takePurchasePromise()?.resolve(value)
  }

  private fun onPurchases(r: BillingResult, purchases: List<Purchase>?) {
    when (r.responseCode) {
      BillingClient.BillingResponseCode.OK ->
          // Never leave the app waiting: with no details, the server hears about it from Google.
          finishPurchase(purchases?.firstOrNull()?.let { purchaseMap(it) } ?: result("pending"))
      BillingClient.BillingResponseCode.USER_CANCELED -> finishPurchase(result("cancelled"))
      BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> finishPurchase(result("owned"))
      else -> takePurchasePromise()?.let { reject(it, r) }
    }
  }

  @ReactMethod
  fun purchase(productId: String, accountId: String, profileId: String, promise: Promise) {
    synchronized(this) {
      if (purchasePromise != null) {
        promise.reject("billing", "A purchase is already open.")
        return
      }
      purchasePromise = promise
    }
    // A connection failure arrives on this promise, so free the slot when it does.
    val connection = object : Promise by promise {
      override fun reject(code: String, message: String?) {
        takePurchasePromise()?.reject(code, message)
      }
    }
    withClient(connection) { billing ->
      val product = QueryProductDetailsParams.Product.newBuilder()
          .setProductId(productId)
          .setProductType(BillingClient.ProductType.INAPP)
          .build()
      val query = QueryProductDetailsParams.newBuilder().setProductList(listOf(product)).build()
      billing.queryProductDetailsAsync(query) { r, details ->
        val found = details.productDetailsList.firstOrNull()
        val activity = reactApplicationContext.currentActivity
        if (r.responseCode != BillingClient.BillingResponseCode.OK || found == null || activity == null) {
          takePurchasePromise()?.reject("billing", "This plan is not available on Google Play yet.")
          return@queryProductDetailsAsync
        }
        val flow = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(found).build()))
            .setObfuscatedAccountId(accountId)
            .setObfuscatedProfileId(profileId)
            .build()
        activity.runOnUiThread {
          val launched = billing.launchBillingFlow(activity, flow)
          if (launched.responseCode != BillingClient.BillingResponseCode.OK) onPurchases(launched, null)
        }
      }
    }
  }

  /** Paid purchases the server has not consumed yet (app closed mid-way, slow payment). */
  @ReactMethod
  fun unconsumed(promise: Promise) {
    withClient(promise) { billing ->
      val query = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()
      billing.queryPurchasesAsync(query) { r, purchases ->
        if (r.responseCode != BillingClient.BillingResponseCode.OK) {
          reject(promise, r)
          return@queryPurchasesAsync
        }
        val list = Arguments.createArray()
        purchases.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }.forEach { list.pushMap(purchaseMap(it)) }
        promise.resolve(list)
      }
    }
  }

  override fun invalidate() {
    client?.endConnection()
    client = null
    super.invalidate()
  }
}
