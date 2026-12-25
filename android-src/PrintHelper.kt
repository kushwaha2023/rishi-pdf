package `in`.rishi.pdf

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import java.io.File
import java.io.FileOutputStream

/**
 * PDF ko Android ke print system me bhejta hai (PrintManager + PrintDocumentAdapter).
 * Rust se JNI ke zariye: PrintHelper.printPdf(context, path, jobName)
 */
object PrintHelper {

    @JvmStatic
    fun printPdf(ctx: Context, path: String, jobName: String) {
        val job = Runnable { doPrint(ctx, path, jobName) }
        if (ctx is android.app.Activity) ctx.runOnUiThread(job) else job.run()
    }

    private fun doPrint(ctx: Context, path: String, jobName: String) {
        val file = File(path)
        if (!file.exists() || file.length() == 0L) return

        val pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
        val renderer = PdfRenderer(pfd)
        val count = renderer.pageCount
        if (count <= 0) {
            renderer.close()
            pfd.close()
            return
        }
        val probe = renderer.openPage(0)
        val wPt = probe.width
        val hPt = probe.height
        probe.close()

        val attrs = PrintAttributes.Builder()
            .setMediaSize(
                if (wPt > hPt) PrintAttributes.MediaSize.ISO_A4.asLandscape()
                else PrintAttributes.MediaSize.ISO_A4.asPortrait()
            )
            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
            .build()

        val adapter = object : PrintDocumentAdapter() {
            override fun onLayout(
                oldAttributes: PrintAttributes?,
                newAttributes: PrintAttributes?,
                cancellationSignal: CancellationSignal?,
                callback: PrintDocumentAdapter.LayoutResultCallback?,
                extras: Bundle?
            ) {
                if (cancellationSignal?.isCanceled == true) {
                    callback?.onLayoutCancelled()
                    return
                }
                val info = PrintDocumentInfo.Builder(jobName)
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .setPageCount(count)
                    .build()
                callback?.onLayoutFinished(info, true)
            }

            override fun onWrite(
                pages: Array<out PageRange>?,
                destination: ParcelFileDescriptor?,
                cancellationSignal: CancellationSignal?,
                callback: PrintDocumentAdapter.WriteResultCallback?
            ) {
                val doc = PdfDocument()
                try {
                    for (i in 0 until count) {
                        if (cancellationSignal?.isCanceled == true) {
                            callback?.onWriteCancelled()
                            return
                        }
                        val page = renderer.openPage(i)
                        val pw = page.width
                        val ph = page.height
                        val scale = 2.0f
                        val bw = (pw * scale).toInt().coerceAtLeast(1)
                        val bh = (ph * scale).toInt().coerceAtLeast(1)
                        val bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
                        val canvas = Canvas(bmp)
                        canvas.drawColor(Color.WHITE)
                        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                        page.close()

                        val info = PdfDocument.PageInfo.Builder(pw, ph, i + 1).create()
                        val outPage = doc.startPage(info)
                        outPage.canvas.drawBitmap(bmp, null, Rect(0, 0, pw, ph), null)
                        doc.finishPage(outPage)
                        bmp.recycle()
                    }
                    val fd = destination?.fileDescriptor
                    if (fd != null) {
                        FileOutputStream(fd).use { out -> doc.writeTo(out) }
                    }
                    callback?.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: Exception) {
                    callback?.onWriteFailed(e.message)
                } finally {
                    try { doc.close() } catch (_: Exception) {}
                    try { renderer.close() } catch (_: Exception) {}
                    try { pfd.close() } catch (_: Exception) {}
                }
            }
        }

        val pm = ctx.getSystemService(Context.PRINT_SERVICE) as PrintManager
        pm.print(jobName, adapter, attrs)
    }
}
