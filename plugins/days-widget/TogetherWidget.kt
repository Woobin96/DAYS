package __DAYS_PACKAGE__.widget

import __DAYS_PACKAGE__.MainActivity
import __DAYS_PACKAGE__.R
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.io.File
import android.util.AtomicFile
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class TogetherWidget : AppWidgetProvider() {
    companion object {
        private fun cache(c: Context) = AtomicFile(File(c.noBackupFilesDir, "days-together"))
        @Synchronized fun publish(c: Context, owner: String, json: String) {
            if (prefs(c).getString("owner","") != owner) return
            val file = cache(c)
            file.delete()
            if (json.isNotEmpty() && owner.isNotEmpty()) {
                runCatching {
                    val body = JSONObject(json).put("owner",owner).put("at", System.currentTimeMillis()).toString()
                    val stream = file.startWrite()
                    try { stream.write(body.toByteArray()); file.finishWrite(stream) }
                    catch (_: Exception) { file.failWrite(stream) }
                }
            }
            refresh(c)
        }
        fun refresh(c: Context) {
            val m = AppWidgetManager.getInstance(c)
            TogetherWidget().onUpdate(c,m,m.getAppWidgetIds(ComponentName(c,TogetherWidget::class.java)))
        }
    }
    override fun onReceive(c:Context,i:Intent) {
        super.onReceive(c,i)
        if (i.action?.startsWith("android.intent.action.") == true) refresh(c)
    }
    override fun onAppWidgetOptionsChanged(c:Context,m:AppWidgetManager,id:Int,options:Bundle) = onUpdate(c,m,intArrayOf(id))
    override fun onUpdate(c:Context,m:AppWidgetManager,ids:IntArray) {
        val now = System.currentTimeMillis()
        val state = runCatching { JSONObject(String(cache(c).readFully(),Charsets.UTF_8)) }.getOrNull()?.takeIf {
            it.optString("owner") == prefs(c).getString("owner","") && now-it.optLong("at") in 0L..86400000L
        }
        val fmt = SimpleDateFormat("yyyy-MM-dd",Locale.US).apply { timeZone=TimeZone.getTimeZone("Asia/Seoul") }
        val today = fmt.format(java.util.Date(now))
        for (id in ids) {
            val options=m.getAppWidgetOptions(id)
            val large=options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,160)>=135
            val v=RemoteViews(c.packageName,R.layout.days_widget_together)
            val since=state?.let {fmt.parse(it.getString("since"))?.time}
            val count=if(since!=null) "D+"+((fmt.parse(today)!!.time-since)/86400000L+1) else "DAYS 열기"
            v.setTextViewText(R.id.our_count,count)
            fun next(key:String)=state?.optJSONArray(key).objects().firstOrNull{it.optString("day")>=today}?.let {it.optString("day").takeLast(5)+"  ·  "+it.optString("title")}
            v.setTextViewText(R.id.our_anniversary,if(state==null)"커플 연결 확인" else next("dates")?:"예정된 기념일 없음")
            v.setTextViewText(R.id.our_date,next("events")?:"예정된 일정 없음")
            v.setViewVisibility(R.id.our_date,if(large&&state!=null) View.VISIBLE else View.GONE)
            listOf(R.id.our_first,R.id.our_second).forEachIndexed { i, target ->
                val sheet=friendSheets[state?.optJSONArray("friends")?.optString(i).orEmpty()]
                v.setViewVisibility(target,if(sheet==null) View.GONE else View.VISIBLE)
                if(sheet!=null) v.setImageViewBitmap(target,Bitmap.createBitmap(BitmapFactory.decodeResource(c.resources,sheet),0,0,32,32))
            }
            val uri=Uri.Builder().scheme("__DAYS_SCHEME__").authority("").path("/").appendQueryParameter("widgetAction","our").appendQueryParameter("widgetOwner",prefs(c).getString("tag","")).appendQueryParameter("widgetTap",id.toString()).build()
            val intent=Intent(Intent.ACTION_VIEW,uri,c,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            v.setOnClickPendingIntent(R.id.our_root,PendingIntent.getActivity(c,id,intent,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            m.updateAppWidget(id,v)
        }
    }
}
