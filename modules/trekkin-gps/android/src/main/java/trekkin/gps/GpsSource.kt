package trekkin.gps

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Looper
import android.os.SystemClock

internal fun Context.hasPermission(name: String) =
  checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED

internal fun Context.canRecord() =
  hasPermission(Manifest.permission.ACCESS_FINE_LOCATION) &&
    (Build.VERSION.SDK_INT < 29 || hasPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION))

internal fun Location.fix(): Map<String, Double> = buildMap {
  put("latitude", latitude)
  put("longitude", longitude)
  put("timestamp", time.toDouble())
  if (hasAccuracy()) put("accuracy", accuracy.toDouble())
  if (hasAltitude()) put("altitude", altitude)
  if (hasSpeed() && speed >= 0) put("speed", speed.toDouble())
  if (hasBearing()) put("heading", bearing.toDouble())
}

/** All registrations and callbacks run on the main looper, including cancellation. */
internal class GpsSource(
  context: Context,
  private val onFix: (Location) -> Unit,
  private val onDisabled: () -> Unit
) : LocationListener {
  private val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
  private val provider = if (context.hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)) {
    LocationManager.GPS_PROVIDER
  } else {
    LocationManager.NETWORK_PROVIDER
  }

  @SuppressLint("MissingPermission")
  fun recent(): Location? = manager.getLastKnownLocation(provider)?.takeIf {
    manager.isProviderEnabled(provider) &&
      SystemClock.elapsedRealtimeNanos() - it.elapsedRealtimeNanos in 0L..15_000_000_000L
  }

  @SuppressLint("MissingPermission")
  fun start(interval: Int, distance: Double) {
    check(manager.isProviderEnabled(provider))
    manager.requestLocationUpdates(provider, interval.toLong(), distance.toFloat(), this, Looper.getMainLooper())
  }

  fun stop() {
    runCatching { manager.removeUpdates(this) }
  }

  override fun onLocationChanged(location: Location) = onFix(location)
  override fun onProviderDisabled(provider: String) = onDisabled()
  override fun onProviderEnabled(provider: String) = Unit

  @Deprecated("Required by Android before API 30")
  override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
}
