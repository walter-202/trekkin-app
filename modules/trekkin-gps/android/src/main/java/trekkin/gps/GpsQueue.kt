package trekkin.gps

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.location.Location
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.Promise
import java.io.File
import java.util.concurrent.Executors

/** Private write-ahead queue. The app acknowledges rows only after its own track commit. */
internal class GpsQueue private constructor(context: Context) : SQLiteOpenHelper(
  context, File(context.noBackupFilesDir, "trekkin-gps.db").path, null, 1
) {
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("""
      CREATE TABLE fixes (
        id INTEGER PRIMARY KEY AUTOINCREMENT, session TEXT NOT NULL,
        latitude REAL NOT NULL, longitude REAL NOT NULL, timestamp INTEGER NOT NULL,
        accuracy REAL, altitude REAL, speed REAL, heading REAL
      )
    """.trimIndent())
    db.execSQL("CREATE INDEX session_order ON fixes(session, id)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

  companion object {
    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private var queue: GpsQueue? = null
    private fun db(context: Context): SQLiteDatabase {
      val instance = queue ?: GpsQueue(context.applicationContext).also { queue = it }
      return instance.writableDatabase
    }

    fun append(context: Context, session: String, location: Location, done: (Boolean) -> Unit) {
      val values = ContentValues().apply {
        put("session", session)
        for ((key, value) in location.fix()) put(key, value)
      }
      io.execute {
        val success = runCatching { db(context).insertOrThrow("fixes", null, values) }.isSuccess
        main.post { done(success) }
      }
    }

    fun read(context: Context, session: String, promise: Promise) {
      execute(context, promise) { database ->
        database.rawQuery(
          "SELECT id,latitude,longitude,timestamp,accuracy,altitude,speed,heading FROM fixes " +
            "WHERE session = ? ORDER BY id LIMIT 128",
          arrayOf(session)
        ).use { rows ->
          val fields = rows.columnNames
          buildList {
            while (rows.moveToNext()) {
              add(buildMap<String, Double> {
                for (index in fields.indices) {
                  if (!rows.isNull(index)) put(fields[index], rows.getDouble(index))
                }
              })
            }
          }
        }
      }
    }

    fun remove(context: Context, session: String, through: Double, promise: Promise) {
      execute(context, promise) { database ->
        database.delete("fixes", "session = ? AND id <= ?", arrayOf(session, through.toLong().toString()))
      }
    }

    private fun execute(context: Context, promise: Promise, operation: (SQLiteDatabase) -> Any) {
      io.execute {
        try {
          promise.resolve(operation(db(context)))
        } catch (error: Exception) {
          promise.reject("ERR_GPS_QUEUE", "No se pudo acceder al registro GPS local.", error)
        }
      }
    }
  }
}
