package `in`.rishi.pdf

import android.app.Activity
import android.content.Context
import android.os.Build
import android.view.WindowInsets

/**
 * Status bar / navigation bar ki height dp me deta hai, taaki UI unke neeche na jaye.
 * Rust se JNI ke zariye: ScreenInsets.insets(context) -> "top,bottom"
 */
object ScreenInsets {

    @JvmStatic
    fun insets(ctx: Context): String {
        var top = 0
        var bottom = 0
        val act = ctx as? Activity
        val view = act?.window?.decorView
        if (view != null) {
            val wi = view.rootWindowInsets
            if (wi != null) {
                if (Build.VERSION.SDK_INT >= 30) {
                    val bars = wi.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                    top = bars.top
                    bottom = bars.bottom
                } else {
                    @Suppress("DEPRECATION")
                    top = wi.systemWindowInsetTop
                    @Suppress("DEPRECATION")
                    bottom = wi.systemWindowInsetBottom
                }
            }
        }
        val density = ctx.resources.displayMetrics.density
        val d = if (density <= 0f) 1f else density
        return (top / d).toInt().toString() + "," + (bottom / d).toInt().toString()
    }
}
