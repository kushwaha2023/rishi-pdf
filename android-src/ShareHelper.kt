package `in`.rishi.pdf

import android.content.Context
import android.content.Intent
import java.io.File

/**
 * Phone ke doosre apps (WhatsApp, Gmail) me PDF bhejna.
 * Rust se JNI: ShareHelper.share(context, path, mime) -> true/false
 */
object ShareHelper {

    @JvmStatic
    fun share(ctx: Context, path: String, mime: String): Boolean {
        return try {
            val f = File(path)
            if (!f.exists()) return false
            val uri = androidx.core.content.FileProvider.getUriForFile(
                ctx,
                ctx.packageName + ".fileprovider",
                f
            )
            val send = Intent(Intent.ACTION_SEND).apply {
                type = if (mime.isEmpty()) "application/pdf" else mime
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(send, "PDF share karo")
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ctx.startActivity(chooser)
            true
        } catch (t: Throwable) {
            false
        }
    }
}
