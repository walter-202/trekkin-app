package trekkin.gpx

import android.content.Intent
import android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Process
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

class TrekkinGpxModule : Module() {
  // JS only receives an opaque, single-use handle, never a content URI.
  private var pending: Pair<String, Uri>? = null
  private var initialized = false

  override fun definition() = ModuleDefinition {
    Name("TrekkinGpx")
    Events("onGpx")
    OnNewIntent { intent -> capture(intent, initial = false) }
    OnActivityEntersForeground { appContext.currentActivity?.intent?.let { capture(it, initial = true) } }
    Function("pending") {
      appContext.currentActivity?.intent?.let { capture(it, initial = true, notify = false) }
      synchronized(this@TrekkinGpxModule) { pending?.first }
    }
    Function("discard") { id: String -> take(id); Unit }
    AsyncFunction("read") { id: String -> take(id)?.let { read(it) } }
    OnDestroy { synchronized(this@TrekkinGpxModule) { pending = null } }
  }

  @Synchronized
  private fun capture(intent: Intent, initial: Boolean, notify: Boolean = true) {
    if (initial && initialized) return
    initialized = true
    val uri = intent.data ?: return
    if (!isGpxIntent(intent.action, intent.type, intent.flags, uri.scheme, uri.authority, uri.userInfo)) return
    // Avoid replay via Activity.getIntent() after a JS reload.
    intent.data = null
    intent.clipData = null
    pending = UUID.randomUUID().toString() to uri
    if (notify) sendEvent("onGpx")
  }

  @Synchronized
  private fun take(id: String): Uri? {
    val request = pending?.takeIf { it.first == id } ?: return null
    pending = null
    return request.second
  }

  private fun read(uri: Uri): String? {
    val context = appContext.reactContext ?: return null
    return try {
      if (uri.authority?.startsWith(context.packageName) != false) return null
      if (context.checkUriPermission(uri, Process.myPid(), Process.myUid(),
          FLAG_GRANT_READ_URI_PERMISSION) != PackageManager.PERMISSION_GRANTED) return null
      val resolver = context.contentResolver
      if (resolver.getType(uri) != GPX_MIME) return null
      resolver.openInputStream(uri)?.use { readBoundedGpx(it) }
    } catch (_: Exception) {
      null // Includes providers revoking the temporary grant or disappearing.
    }
  }
}
