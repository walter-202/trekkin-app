// Run on the JVM from the repository root, using an installed Android platform.
// kotlinc -cp "$ANDROID_JAR" modules/trekkin-gpx/android/src/main/java/trekkin/gpx/GpxPolicy.kt scripts/qa/android_gpx.kt -include-runtime -d /tmp/trekkin-gpx-test.jar
// java -jar /tmp/trekkin-gpx-test.jar
package trekkin.gpx

import android.content.Intent
import java.io.ByteArrayInputStream

fun main() {
  fun valid(action:String = Intent.ACTION_VIEW, type:String? = "application/gpx+xml",
      flags:Int = Intent.FLAG_GRANT_READ_URI_PERMISSION, scheme:String = "content",
      authority:String = "com.example.documents", userInfo:String? = null) =
    isGpxIntent(action, type, flags, scheme, authority, userInfo)
  check(valid())
  check(!valid(action = Intent.ACTION_SEND))
  check(!valid(flags = 0))
  check(!valid(flags = Intent.FLAG_GRANT_WRITE_URI_PERMISSION))
  check(!valid(flags = Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY or Intent.FLAG_GRANT_READ_URI_PERMISSION))
  check(!valid(type = "application/octet-stream"))
  check(!valid(type = "application/xml"))
  check(!valid(type = null))
  check(!valid(authority = ""))
  check(!valid(userInfo = "0"))
  for (scheme in listOf("file","http","https")) check(!valid(scheme = scheme))
  val gpx = "<gpx><name>La Paz, vía antigua</name></gpx>"
  check(readBoundedGpx(gpx.byteInputStream()) == gpx)
  check(readBoundedGpx(ByteArrayInputStream(ByteArray(0))) == null)
  check(readBoundedGpx(ByteArrayInputStream(ByteArray(2097152)))?.length == 2097152)
  val big = ByteArrayInputStream(ByteArray(4194304))
  check(readBoundedGpx(big) == null)
  check(big.available() == 2097151)
  println("18 Android GPX intent policy and bounded-stream checks passed.")
}
