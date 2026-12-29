package __DAYS_PACKAGE__.widget

import __DAYS_PACKAGE__.MainActivity
import __DAYS_PACKAGE__.R
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.util.AtomicFile
import android.view.View
import android.widget.RemoteViews
import java.io.File
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import org.json.JSONObject

class RoutineWidget : AppWidgetProvider() {
    companion object {
        private fun cache(c: Context) = AtomicFile(File(c.noBackupFilesDir, "days-routine"))
        @Synchronized fun publish(c: Context, owner: String, json: String) {
            if (prefs(c).getString("owner", "") != owner) return
            val file = cache(c)
            if (json.isEmpty() || owner.isEmpty()) file.delete()
            else runCatching {
                val bytes = JSONObject(json).put("owner", owner).toString().toByteArray()
                if (runCatching { file.readFully().contentEquals(bytes) }.getOrDefault(false)) return
                val stream = file.startWrite()
                try { stream.write(bytes); file.finishWrite(stream) }
                catch (e: Exception) { file.failWrite(stream); throw e }
            }.onFailure { file.delete() }
            refresh(c)
        }
        fun refresh(c: Context) {
            val m = AppWidgetManager.getInstance(c)
            RoutineWidget().onUpdate(c, m, m.getAppWidgetIds(ComponentName(c, RoutineWidget::class.java)))
        }
    }

    override fun onReceive(c: Context, i: Intent) {
        super.onReceive(c, i)
        if (i.action?.startsWith("android.intent.action.") == true) refresh(c)
    }
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, options: Bundle) =
        onUpdate(c, m, intArrayOf(id))

    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        val options = prefs(c)
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("Asia/Seoul")
        }.format(java.util.Date())
        val data = runCatching { JSONObject(String(cache(c).readFully(), Charsets.UTF_8)) }.getOrNull()
            ?.takeIf { it.optString("owner") == options.getString("owner","") && it.optString("today") == today }
        val layout = when (options.getString("theme", "system")) {
            "dark" -> R.layout.days_widget_routine_dark
            "light" -> R.layout.days_widget_routine_light
            else -> R.layout.days_widget_routine
        }
        for (id in ids) {
            val size = m.getAppWidgetOptions(id)
            val portrait = c.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
            val width = size.getInt(if (portrait) AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH else AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 250)
            val height = size.getInt(if (portrait) AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 150)
            val scale = c.resources.configuration.fontScale.coerceAtLeast(1f)
            val large = width >= 220 && height / scale >= 220
            val limit = if (width < 190) 0 else ((height / scale - (if (large) 145 else 92)) / 21).toInt().coerceIn(0,7)
            val v = RemoteViews(c.packageName, layout)
            val total = data?.optInt("total") ?: 0
            val done = data?.optInt("done") ?: 0
            val rate = data?.optInt("percent") ?: 0
            val sheet = friendSheets[options.getString("friend", "")]
            v.setViewVisibility(R.id.routine_friend, if (sheet != null && width >= 118) View.VISIBLE else View.GONE)
            if (sheet != null) v.setImageViewBitmap(R.id.routine_friend, Bitmap.createBitmap(BitmapFactory.decodeResource(c.resources,sheet),0,0,32,32))
            v.setTextViewText(R.id.routine_value, when {
                data == null -> "앱 열기"
                total == 0 -> "오늘은 휴식"
                else -> "$rate%  ·  $done/$total"
            })
            val rows = data?.optJSONArray("items").objects().take(limit).map {
                val amount = if (it.optInt("goal") > 1) "  ${it.optInt("amount")}/${it.optInt("goal")}" else ""
                (if (it.optBoolean("done")) "✓  " else "○  ") + it.optString("title").take((width/18-4).coerceIn(3,24)) + amount
            }
            v.setTextViewText(R.id.routine_list, rows.joinToString("\n"))
            v.setViewVisibility(R.id.routine_list, if (rows.isEmpty()) View.GONE else View.VISIBLE)
            v.setViewVisibility(R.id.routine_week, if (large && data != null) View.VISIBLE else View.GONE)
            val week = data?.optJSONArray("week")
            if (week != null) {
                val marks = (0..6).joinToString("  ") { when (week.optInt(it)) {
                    100 -> "●"; -1 -> "–"; 0 -> "○"; else -> "◐"
                } }
                v.setTextViewText(R.id.routine_week,"최고 연속 ${data.optInt("streak")}회\n월  $marks  일")
            }
            val uri = Uri.Builder().scheme("__DAYS_SCHEME__").authority("").path("/task")
                .appendQueryParameter("widgetAction","routine").appendQueryParameter("widgetOwner",options.getString("tag",""))
                .appendQueryParameter("widgetTap",id.toString()).build()
            val intent = Intent(Intent.ACTION_VIEW,uri,c,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            v.setOnClickPendingIntent(R.id.routine_root,PendingIntent.getActivity(c,id,intent,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            m.updateAppWidget(id,v)
        }
    }
}
