package trekkin.gpx

import android.content.Intent
import android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
import java.io.InputStream

internal const val GPX_MIME = "application/gpx+xml"

internal fun isGpxIntent(
  action: String?, type: String?, flags: Int, scheme: String?, authority: String?, userInfo: String?
) = action == Intent.ACTION_VIEW && type == GPX_MIME &&
  flags and FLAG_GRANT_READ_URI_PERMISSION != 0 &&
  flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0 &&
  scheme == "content" && !authority.isNullOrBlank() && userInfo == null

// A provider may not report a size or offer a seekable file.
internal fun readBoundedGpx(input: InputStream): String? {
  val buffer = ByteArray(2 * 1024 * 1024 + 1)
  var size = 0
  while (size < buffer.size) {
    val count = input.read(buffer, size, buffer.size - size)
    if (count < 0) break
    if (count == 0) return null
    size += count
  }
  return if (size in 1 until buffer.size) String(buffer, 0, size, Charsets.UTF_8) else null
}
