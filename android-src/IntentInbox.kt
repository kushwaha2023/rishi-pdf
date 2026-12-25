package `in`.rishi.pdf

import android.content.Context
import android.net.Uri
import android.util.Base64
import java.io.InputStream

/**
 * "Open with / Share" se aaya hua URI yahan rakha jata hai.
 * MainActivity intent ko yahan daalti hai, Rust (JNI) ise uthata hai.
 */
object IntentInbox {

    @Volatile
    private var pending: String = ""

    @JvmStatic
    fun put(uri: String) {
        pending = uri
    }

    @JvmStatic
    fun take(): String {
        val u = pending
        pending = ""
        return u
    }
}

/**
 * content:// URI (WhatsApp/Downloads se share ki hui PDF) ko padhta hai.
 * Rust se JNI: UriReader.readB64(context, uri) -> base64 (khaali = fail)
 */
object UriReader {

    @JvmStatic
    fun readB64(ctx: Context, uri: String): String {
        var stream: InputStream? = null
        return try {
            val u = Uri.parse(uri)
            stream = if (u.scheme == "file") {
                java.io.FileInputStream(java.io.File(u.path ?: ""))
            } else {
                ctx.contentResolver.openInputStream(u)
            }
            if (stream == null) "" else {
                val bytes = stream.readBytes()
                Base64.encodeToString(bytes, Base64.NO_WRAP)
            }
        } catch (t: Throwable) {
            ""
        } finally {
            try { stream?.close() } catch (_: Throwable) { }
        }
    }

    @JvmStatic
    fun displayName(ctx: Context, uri: String): String {
        return try {
            val u = Uri.parse(uri)
            if (u.scheme == "file") {
                java.io.File(u.path ?: "").name
            } else {
                var name = ""
                ctx.contentResolver.query(u, null, null, null, null)?.use { c ->
                    val i = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                    if (i >= 0 && c.moveToFirst()) name = c.getString(i) ?: ""
                }
                if (name.isEmpty()) "shared.pdf" else name
            }
        } catch (t: Throwable) {
            "shared.pdf"
        }
    }
}
