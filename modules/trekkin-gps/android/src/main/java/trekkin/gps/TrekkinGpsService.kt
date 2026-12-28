package trekkin.gps

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.ResultReceiver

/** Continues collecting when React is suspended. No network or JS runtime required. */
class TrekkinGpsService : Service() {
  companion object {
    private const val CHANNEL = "trekkin.gps"
    private const val NOTIFICATION = 6808
    internal var active: TrekkinGpsService? = null
      private set
    internal var observer: ((Boolean) -> Unit)? = null
    @Volatile
    internal var cancelPending: Boolean = false
  }

  private var session: String? = null
  private var source: GpsSource? = null

  internal fun isRecording(key: String): Boolean = session == key && source != null

  override fun onBind(intent: Intent?): IBinder? = null

  @Suppress("DEPRECATION")
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val reply = intent?.getParcelableExtra<ResultReceiver>("reply")
    val key = intent?.getStringExtra("session")
    try {
      // Fulfill Android 8+ startForegroundService() contract before validating or stopping.
      showNotification()
      if (cancelPending) {
        cancelPending = false
        reply?.send(0, null)
        shutdown()
        return START_NOT_STICKY
      }
      check(intent != null && !key.isNullOrBlank() && canRecord())
      if (session != key || source == null) {
        release()
        session = key
        val gps = GpsSource(this, { location ->
          if (session == key) {
            if (!canRecord()) fail()
            else GpsQueue.append(applicationContext, key, location) { success ->
              if (session == key) {
                if (success) observer?.invoke(true) else fail()
              }
            }
          }
        }, { if (session == key) fail() })
        source = gps
        gps.start(intent.getIntExtra("interval", 2500), intent.getDoubleExtra("distance", 5.0))
        active = this
      }
      reply?.send(1, null)
      return START_REDELIVER_INTENT
    } catch (_: Exception) {
      cancelPending = false
      reply?.send(0, null)
      shutdown()
      return START_NOT_STICKY
    }
  }

  @Suppress("DEPRECATION")
  private fun showNotification() {
    val builder = if (Build.VERSION.SDK_INT >= 26) {
      val notifications = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      notifications.createNotificationChannel(
        NotificationChannel(CHANNEL, "Grabación GPS", NotificationManager.IMPORTANCE_LOW)
      )
      Notification.Builder(this, CHANNEL)
    } else {
      Notification.Builder(this)
    }
    packageManager.getLaunchIntentForPackage(packageName)?.let { launch ->
      builder.setContentIntent(
        PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      )
    }
    val notification = builder
      .setSmallIcon(android.R.drawable.ic_menu_mylocation)
      .setContentTitle("Grabando ruta")
      .setContentText("Trekkin registra tu recorrido en segundo plano.")
      .setCategory(Notification.CATEGORY_SERVICE)
      .setOnlyAlertOnce(true)
      .setOngoing(true)
      .build()
    if (Build.VERSION.SDK_INT >= 29) {
      startForeground(NOTIFICATION, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
    } else {
      startForeground(NOTIFICATION, notification)
    }
  }

  private fun release() {
    session = null
    source?.stop()
    source = null
    if (active === this) active = null
  }

  private fun fail() {
    shutdown()
    observer?.invoke(false)
  }

  internal fun shutdown() {
    release()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    release()
    super.onDestroy()
  }
}
