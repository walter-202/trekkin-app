package trekkin.gps

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ResultReceiver
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TrekkinGpsModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext
  private var visible = true
  private var startingService = false
  private var watch: GpsSource? = null
  private var resumeWatch: (() -> Unit)? = null
  private var watchId = 0
  private val cancelFixes = mutableSetOf<Runnable>()
  private val serviceEvent: (Boolean) -> Unit = { ok ->
    if (visible) sendEvent(if (ok) "onGpsQueue" else "onGpsServiceError")
  }

  override fun definition() = ModuleDefinition {
    Name("TrekkinGps")
    Events("onGpsFix", "onGpsError", "onGpsQueue", "onGpsServiceError")

    Function("needsSystemGps") {
      try {
        @Suppress("DEPRECATION")
        !context.packageManager.getApplicationInfo("com.google.android.gms", 0).enabled
      } catch (_: PackageManager.NameNotFoundException) {
        true
      }
    }

    AsyncFunction("getFix") { promise: Promise ->
      getFix(promise)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("watch") { id: Int, interval: Int, distance: Double ->
      stopWatch()
      watchId = id
      TrekkinGpsService.observer = serviceEvent
      resumeWatch = {
        try {
          startWatch(id, interval, distance)
        } catch (_: Exception) {
          sendEvent("onGpsError", mapOf("watchId" to id))
        }
      }
      if (visible) startWatch(id, interval, distance)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("unwatch") { id: Int ->
      if (id == watchId) stopWatch()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("startRecording") { session: String, interval: Int, distance: Double, promise: Promise ->
      // A permission dialog can briefly resume React just before the camera
      // covers it again. Only a NEW service needs the activity in foreground.
      when {
        !context.canRecord() -> promise.resolve(false)
        TrekkinGpsService.active?.isRecording(session) == true -> promise.resolve(true)
        visible -> startService(session, interval, distance, promise)
        else -> promise.resolve(false)
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopRecording") {
      val service = TrekkinGpsService.active
      if (service != null) {
        startingService = false
        TrekkinGpsService.cancelPending = false
        service.shutdown()
      } else if (startingService) {
        // Avoid stopService() before startForeground() finishes on Android 8+.
        TrekkinGpsService.cancelPending = true
      } else {
        runCatching { context.stopService(Intent(context, TrekkinGpsService::class.java)) }
      }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("pending") { session: String, promise: Promise ->
      GpsQueue.read(context, session, promise)
    }
    AsyncFunction("acknowledge") { session: String, through: Double, promise: Promise ->
      GpsQueue.remove(context, session, through, promise)
    }

    OnActivityEntersBackground {
      visible = false
      suspendWatch()
    }
    OnActivityEntersForeground {
      visible = true
      resumeWatch?.invoke()
    }
    OnDestroy {
      visible = false
      stopWatch()
    }
  }

  private fun startWatch(id: Int, interval: Int, distance: Double) {
    watch?.stop()
    val gps = GpsSource(context, { position ->
      // Once a service is active, JS consumes its durable queue in order.
      if (visible && id == watchId && TrekkinGpsService.active == null) {
        sendEvent("onGpsFix", position.fix() + ("watchId" to id.toDouble()))
      }
    }, { if (visible && id == watchId) sendEvent("onGpsError", mapOf("watchId" to id)) })
    watch = gps
    gps.start(interval, distance)
  }

  private fun suspendWatch() {
    watch?.stop()
    watch = null
    cancelFixes.toList().forEach { it.run() }
  }

  private fun stopWatch() {
    suspendWatch()
    watchId = 0
    resumeWatch = null
    if (TrekkinGpsService.observer === serviceEvent) TrekkinGpsService.observer = null
  }

  private fun getFix(promise: Promise) {
    if (!visible) {
      promise.resolve(null)
      return
    }
    lateinit var gps: GpsSource
    lateinit var timeout: Runnable
    fun complete(location: Location?) {
      if (!cancelFixes.remove(timeout)) return
      main.removeCallbacks(timeout)
      gps.stop()
      promise.resolve(location?.fix())
    }
    timeout = Runnable { complete(null) }
    gps = GpsSource(context, ::complete, { complete(null) })
    cancelFixes.add(timeout)
    try {
      val last = gps.recent()
      if (last != null) {
        complete(last)
      } else {
        main.postDelayed(timeout, 12000)
        gps.start(0, 0.0)
      }
    } catch (_: Exception) {
      complete(null)
    }
  }

  private fun startService(session: String, interval: Int, distance: Double, promise: Promise) {
    var pending = true
    TrekkinGpsService.cancelPending = false
    startingService = true
    val timeout = Runnable {
      if (pending) {
        pending = false
        startingService = false
        promise.resolve(false)
      }
    }
    val reply = object : ResultReceiver(main) {
      override fun onReceiveResult(resultCode: Int, resultData: Bundle?) {
        if (!pending) return
        pending = false
        startingService = false
        main.removeCallbacks(timeout)
        promise.resolve(resultCode == 1)
      }
    }
    val intent = Intent(context, TrekkinGpsService::class.java)
      .putExtra("session", session)
      .putExtra("interval", interval)
      .putExtra("distance", distance)
      .putExtra("reply", reply)
    try {
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent)
      else context.startService(intent)
      main.postDelayed(timeout, 10000)
    } catch (_: Exception) {
      pending = false
      startingService = false
      main.removeCallbacks(timeout)
      promise.resolve(false)
    }
  }
}
