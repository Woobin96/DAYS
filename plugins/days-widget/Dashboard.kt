package __DAYS_PACKAGE__.widget

import __DAYS_PACKAGE__.MainActivity
import __DAYS_PACKAGE__.R
import android.app.PendingIntent
import android.appwidget.*
import android.content.*
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.util.AtomicFile
import android.view.View
import android.widget.RemoteViews
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.text.SimpleDateFormat
import java.util.*
import org.json.JSONArray
import org.json.JSONObject

private val types =
    listOf(
        DayWidget::class.java,
        TodayWidget::class.java,
        TaskWidget::class.java,
        MonthWidget::class.java,
        OverviewWidget::class.java,
    )
private val labels = listOf("디데이", "오늘의 일정", "오늘의 할 일", "월간 캘린더", "DAYS Overview")
private val routes = listOf("dday", "", "task", "calendar", "")

internal fun prefs(c: Context) = c.getSharedPreferences("days_widget_options", 0)

private fun file(c: Context) = AtomicFile(File(c.noBackupFilesDir, "days-widget-v1"))

private fun read(c: Context) =
    runCatching { JSONObject(String(file(c).readFully(), Charsets.UTF_8)) }.getOrNull()

private fun redraw(c: Context) {
    val manager = AppWidgetManager.getInstance(c)
    val dateIds = manager.getAppWidgetIds(ComponentName(c, DaysDateWidget::class.java))
    if (dateIds.isNotEmpty()) DaysDateWidget().onUpdate(c, manager, dateIds)
    types.forEach { type ->
        val ids = manager.getAppWidgetIds(ComponentName(c, type))
        if (ids.isNotEmpty()) type.getDeclaredConstructor().newInstance().onUpdate(c, manager, ids)
    }
}

class WidgetPackage : ReactPackage {
    override fun createNativeModules(c: ReactApplicationContext): List<NativeModule> =
        listOf(WidgetBridge(c))

    override fun createViewManagers(c: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}

class WidgetBridge(private val c: ReactApplicationContext) : ReactContextBaseJavaModule(c) {
    private val store = WidgetStore(c.applicationContext)

    override fun getName() = "DaysWidgets"

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun valid(tag: String): Boolean = store.valid(tag)

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun account(id: String): Boolean = store.account(id)

    @ReactMethod
    fun friend(owner: String, id: String, theme: String) {
        store.friend(owner, id, theme)
    }

    @ReactMethod
    fun routine(owner: String, json: String) { RoutineWidget.publish(c, owner, json) }

    @ReactMethod
    fun together(owner: String, json: String) { TogetherWidget.publish(c, owner, json) }

    @ReactMethod
    fun publish(id: String, json: String) {
        store.publish(id, json)
    }

    @ReactMethod
    fun failed(id: String) {
        store.failed(id)
    }
}

class WidgetStore(private val c: Context) {
    @Synchronized
    fun friend(owner: String, id: String, theme: String) {
        val settings = prefs(c)
        if (owner.isEmpty() || settings.getString("owner", "") != owner) return
        val next = id.takeIf { it in friendSheets } ?: ""
        if (settings.getString("friend", "") == next && settings.getString("theme", "system") == theme) return
        settings.edit().putString("friend", next).putString("theme", theme).commit()
        RoutineWidget.refresh(c)
        redraw(c)
    }

    fun valid(tag: String): Boolean = tag.isNotEmpty() && tag == prefs(c).getString("tag", "")

    @Synchronized
    fun account(id: String): Boolean {
        val p = prefs(c)
        if (id.isEmpty() || id != p.getString("owner", "")) {
            file(c).delete()
            p.edit()
                .clear()
                .putString("theme", p.getString("theme", "system"))
                .putString("owner", id)
                .putString("tag", UUID.randomUUID().toString())
                .commit()
            TogetherWidget.publish(c,id,"")
            RoutineWidget.publish(c,id,"")
            redraw(c)
        }
        return true
    }

    @Synchronized
    fun publish(id: String, json: String) {
        if (id.isEmpty() || prefs(c).getString("owner", "") != id) return
        val f = file(c)
        try {
            val data = JSONObject(json)
            require(data.getInt("schema") == 1)
            data.put("owner", id)
            val bytes = data.toString().toByteArray()
            if (!prefs(c).getBoolean("failed", false) && runCatching { f.readFully().contentEquals(bytes) }.getOrDefault(false)) return
            val stream = f.startWrite()
            try {
                stream.write(bytes)
                f.finishWrite(stream)
            } catch (e: Exception) {
                f.failWrite(stream)
                throw e
            }
            prefs(c).edit().remove("failed").apply()
        } catch (e: Exception) {
            prefs(c).edit().putBoolean("failed", true).apply()
        }
        redraw(c)
    }

    @Synchronized
    fun failed(id: String) {
        if (prefs(c).getString("owner", "") == id && !prefs(c).getBoolean("failed", false)) {
            prefs(c).edit().putBoolean("failed", true).apply()
            redraw(c)
        }
    }
}

internal fun JSONArray?.objects() =
    (0 until (this?.length() ?: 0)).mapNotNull { this?.optJSONObject(it) }

// Row order is shared with scripts/friends.mjs. Only a single tile crosses RemoteViews.
internal val friendSheets = mapOf(
    "momo" to R.drawable.days_friend_momo, "dubu" to R.drawable.days_friend_dubu,
    "bini" to R.drawable.days_friend_bini, "bam" to R.drawable.days_friend_bam,
    "pipi" to R.drawable.days_friend_pipi, "peng" to R.drawable.days_friend_peng,
    "foxy" to R.drawable.days_friend_foxy, "mung" to R.drawable.days_friend_mung,
    "bit" to R.drawable.days_friend_bit,
    "phoenix" to R.drawable.days_friend_phoenix,
    "draco" to R.drawable.days_friend_draco,
    "ghosty" to R.drawable.days_friend_ghosty,
)
internal class WidgetTheme(context: Context) {
    private val mode = prefs(context).getString("theme", "system")
    private fun resource(system: Int, light: Int, dark: Int) = when (mode) {
        "light" -> light
        "dark" -> dark
        else -> system
    }
    val date = resource(R.layout.days_widget_date, R.layout.days_widget_date_light, R.layout.days_widget_date_dark)
    val panel = resource(R.layout.days_widget_panel, R.layout.days_widget_panel_light, R.layout.days_widget_panel_dark)
    val row = resource(R.layout.days_widget_row, R.layout.days_widget_row_light, R.layout.days_widget_row_dark)
    val colors = if (mode == "light" || mode == "dark") {
        val config = Configuration(context.resources.configuration)
        val night = if (mode == "dark") Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
        config.uiMode = (config.uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or night
        context.createConfigurationContext(config)
    } else context
}
internal enum class FriendPose {
    IDLE, MORNING, BUSY, UPCOMING, HAPPY, COMPLETE, DDAY, SLEEP, EMPTY, LOADING, OFFLINE, ERROR
}
internal fun renderFriend(c: Context, views: RemoteViews, visible: Boolean, pose: FriendPose) {
    views.setViewVisibility(R.id.widget_friend, View.GONE)
    if (!visible) return
    val image = friendTile(c,pose) ?: return
    views.setImageViewBitmap(R.id.widget_friend, image)
    views.setViewVisibility(R.id.widget_friend, View.VISIBLE)
}

internal fun friendTile(c: Context, pose: FriendPose): Bitmap? {
    val sheet = friendSheets[prefs(c).getString("friend", "")] ?: return null
    return runCatching {
        val atlas = BitmapFactory.decodeResource(c.resources, sheet)
        val tile = Bitmap.createBitmap(atlas, 0, pose.ordinal * 32, 32, 32)
        Bitmap.createScaledBitmap(tile, 96, 96, false)
    }.getOrNull()
}

internal fun friendPose(kind: Int, data: JSONObject, today: String, stale: Boolean,
                        todayEvents: List<JSONObject>, tasks: List<JSONObject> = emptyList(), done: Int = 0): FriendPose {
    val day = data.optJSONObject("dates")?.optJSONObject(today)
    val instant = System.currentTimeMillis()
    val friendZone = TimeZone.getTimeZone(data.optString("friendZone", "Asia/Seoul"))
    val hour = Calendar.getInstance(friendZone).get(Calendar.HOUR_OF_DAY)
    val agenda = kind == 1 || kind == 3 || kind == 4
    return when {
        (kind == 0 || kind == 3 || kind == 4) && day?.optBoolean("celebrating") == true -> FriendPose.DDAY
        stale -> FriendPose.OFFLINE
        agenda && todayEvents.any {
            it.optLong("startMs") <= instant && instant < it.optLong("endMs")
        } -> FriendPose.BUSY
        agenda && todayEvents.any { it.optLong("startMs") - instant in 1L..1800000L } -> FriendPose.UPCOMING
        kind == 2 && tasks.isNotEmpty() && tasks.size == done -> FriendPose.COMPLETE
        hour >= 23 || hour < 6 -> FriendPose.SLEEP
        hour < 11 -> FriendPose.MORNING
        kind == 2 && tasks.isEmpty() || (kind == 1 || kind == 3) && todayEvents.isEmpty() -> FriendPose.EMPTY
        else -> FriendPose.IDLE
    }
}

internal fun stamp(date: Date, pattern: String) =
    SimpleDateFormat(pattern, Locale.KOREA)
        .apply { timeZone = TimeZone.getTimeZone("Asia/Seoul") }
        .format(date)

class DayWidget : Dashboard(0)

class TodayWidget : Dashboard(1)

class TaskWidget : Dashboard(2)

class MonthWidget : Dashboard(3)

class OverviewWidget : Dashboard(4)

open class Dashboard(private val kind: Int) : AppWidgetProvider() {
    override fun onDeleted(c: Context, ids: IntArray) {
        val edit = prefs(c).edit()
        ids.forEach {
            edit
                .remove("month" + it)
                .remove("day" + it)
                .remove("hidden" + it)
                .remove("selectedDate" + it)
        }
        edit.apply()
    }

    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) {
        onUpdate(c, m, intArrayOf(id))
    }

    override fun onReceive(c: Context, i: Intent) {
        if (i.action == "__DAYS_PACKAGE__.WIDGET_OPTION") {
            val id = i.getIntExtra("widget", -1)
            val m = AppWidgetManager.getInstance(c)
            if (m.getAppWidgetInfo(id)?.provider != ComponentName(c, javaClass)) return
            val p = prefs(c)
            if (i.getIntExtra("delta", 0) == 2) {
                p.edit().putBoolean("hidden" + id, !p.getBoolean("hidden" + id, false)).apply()
                onUpdate(c, m, intArrayOf(id))
                return
            }
            if (kind == 3) {
                // Keep old relative offsets readable and let zero track the current month.
                val step = i.getIntExtra("delta", 0)
                if (step !in -1..1) return
                val next = if (step == 0) 0 else (p.getInt("month" + id, 0) + step).coerceIn(-120, 120)
                p.edit().putInt("month" + id, next).apply()
            }
            if (kind == 0) p.edit().putString("day" + id, i.getStringExtra("selected")).apply()
            onUpdate(c, m, intArrayOf(id))
            return
        }
        if (kind == 3 && i.action in setOf(Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_DATE_CHANGED,
                Intent.ACTION_TIME_CHANGED, Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_CONFIGURATION_CHANGED,
                Intent.ACTION_MY_PACKAGE_REPLACED)) {
            redraw(c)
            return
        }
        super.onReceive(c, i)
    }

    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        val data =
            read(c)?.takeIf {
                it.optInt("schema") == 1 && it.optString("owner") == prefs(c).getString("owner", "")
            }
        ids.forEach { id -> render(c, m, id, data) }
    }

    private fun render(c: Context, m: AppWidgetManager, id: Int, data: JSONObject?) {
        val pkg = c.packageName
        val theme = WidgetTheme(c)
        val today = stamp(Date(), "yyyy-MM-dd")
        val opts = m.getAppWidgetOptions(id)
        val config = c.resources.configuration
        val portrait = config.orientation != Configuration.ORIENTATION_LANDSCAPE
        val minHeight = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 160)
        val height = if (portrait) opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, minHeight)
            else minHeight
        val minWidth = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 240)
        val width = if (portrait) minWidth
            else opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, minWidth)
        val stale = prefs(c).getBoolean("failed", false) || data?.optBoolean("googleError") == true
        fun tap(route: String, params: Map<String, String> = emptyMap()): PendingIntent {
            val uri = Uri.Builder().scheme("__DAYS_SCHEME__").authority("").path("/" + route)
            params.forEach { (k, value) -> uri.appendQueryParameter(k, value) }
            uri.appendQueryParameter("widgetOwner", prefs(c).getString("tag", ""))
            uri.appendQueryParameter("widgetTap", if (kind == 3) "$id-${params["date"]}-${params["widgetAction"].orEmpty()}" else id.toString())
            val intent =
                Intent(Intent.ACTION_VIEW, uri.build(), c, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            return PendingIntent.getActivity(
                c,
                id,
                intent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
        }
        fun option(delta: Int, selected: String = ""): PendingIntent {
            val i =
                Intent(c, javaClass)
                    .setAction("__DAYS_PACKAGE__.WIDGET_OPTION")
                    .setData(
                        Uri.parse(
                            "days-widget://option/" + id + "/" + delta + "/" + Uri.encode(selected)
                        )
                    )
                    .putExtra("widget", id)
                    .putExtra("delta", delta)
                    .putExtra("selected", selected)
            return PendingIntent.getBroadcast(
                c,
                id,
                i,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }
        if (kind == 3) {
            val view = monthViews(c, id, data, stale, opts, today, { option(it) }) { date, create ->
                val params = mutableMapOf("date" to date)
                if (create) params["widgetAction"] = "create"
                tap("calendar", params)
            }
            m.updateAppWidget(id, view)
            return
        }
        val v = RemoteViews(pkg, theme.panel)
        val density = c.resources.displayMetrics.density
        val side = ((if (width < 260) 6 else 12) * density).toInt()
        val vertical = (12 * density).toInt()
        v.setViewPadding(R.id.widget_panel, side, vertical, side, vertical)
        val rowHeight = maxOf(28, kotlin.math.ceil(21 * config.fontScale).toInt())
        val contentHeight = height - 72 - (if (kind == 2 || kind == 4) 6 else 0)
        val showWarningRow = stale && contentHeight >= rowHeight * 4
        val available = contentHeight - (if (showWarningRow) rowHeight else 0)
        val maxRows = (available / rowHeight).coerceIn(1, 8)
        fun line(text: String, action: PendingIntent? = null, color: String? = null) {
            val r = RemoteViews(pkg, theme.row)
            val formatted = android.text.SpannableString(text)
            val split = text.indexOf("  ")
            if (split > 0) {
                formatted.setSpan(
                    android.text.style.StyleSpan(android.graphics.Typeface.BOLD),
                    0,
                    split,
                    android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE,
                )
                if (kind == 0)
                    formatted.setSpan(
                        android.text.style.ForegroundColorSpan(
                            theme.colors.getColor(R.color.days_widget_primary)
                        ),
                        0,
                        split,
                        android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE,
                    )
            }
            r.setTextViewText(R.id.widget_line, formatted)
            if (kind == 0 && maxRows == 1 && available >= 38 * config.fontScale)
                r.setInt(R.id.widget_line, "setMaxLines", 2)
            if (color != null)
                runCatching {
                    r.setInt(R.id.widget_line, "setBackgroundColor", Color.TRANSPARENT)
                    r.setTextColor(R.id.widget_marker, Color.parseColor(color))
                    r.setTextViewText(R.id.widget_marker, "●")
                }
            if (action != null) r.setOnClickPendingIntent(R.id.widget_line, action)
            v.addView(R.id.widget_rows, r)
        }
        v.removeAllViews(R.id.widget_grid)
        v.setViewVisibility(R.id.widget_grid, View.GONE)
        v.removeAllViews(R.id.widget_rows)
        v.setTextViewText(R.id.widget_prev, "")
        v.setTextViewText(R.id.widget_next, "")
        v.setViewVisibility(R.id.widget_prev, View.GONE)
        v.setViewVisibility(R.id.widget_next, View.GONE)
        v.setViewVisibility(R.id.widget_heading, View.VISIBLE)
        v.setViewVisibility(R.id.widget_progress, View.GONE)
        v.setTextViewText(
            R.id.widget_privacy,
            if (prefs(c).getBoolean("hidden" + id, false)) "표시" else "숨김",
        )
        v.setOnClickPendingIntent(R.id.widget_privacy, option(2))
        v.setTextViewText(
            R.id.widget_heading,
            if (kind == 0) labels[kind] else labels[kind] + "  ·  " + stamp(Date(), "M.d E"),
        )
        v.setOnClickPendingIntent(R.id.widget_heading, tap(routes[kind]))
        val p = prefs(c)
        v.setViewVisibility(R.id.widget_friend, View.GONE)
        if (p.getBoolean("hidden" + id, false)) line("내용 숨김")
        else if (p.getString("owner", "").isNullOrEmpty()) line("로그인하기", tap(""))
        else if (
            data == null || today >= data.optString("until") || today < data.optString("today")
        )
            line(if (p.getBoolean("failed", false)) "연결 확인 · 앱 열기" else "앱에서 새로고침", tap(""))
        else {
            val day = data.optJSONObject("dates")?.optJSONObject(today)
            val cards = day?.optJSONArray("days").objects()
            val all = data.optJSONArray("events").objects()
            fun events(date: String) =
                all.filter { it.optString("from") <= date && it.optString("to") >= date }
            val todayEvents = events(today)
            val currentTasks = today < data.optString("until")
            val tasks =
                if (currentTasks)
                    data.optJSONArray("tasks").objects().filter { it.optString("due") == today }
                else emptyList()
            val done = tasks.count { it.optBoolean("done") }
            val pose = friendPose(kind,data,today,stale,todayEvents,tasks,done)
            val enoughSpace = when (kind) {
                0 -> width >= 214 || (width >= 148 && cards.size < 2)
                else -> width >= 264
            }
            renderFriend(c, v, enoughSpace, pose)
            if (stale && !showWarningRow)
                v.setTextViewText(R.id.widget_heading, "연결 확인 · 마지막 조회")
            fun card(x: JSONObject) {
                line(
                    x.optString("value") +
                        "  " +
                        x.optString("title") +
                        " · " +
                        x.optString("date"),
                    tap("dday", mapOf("item" to x.optString("id"))),
                )
            }
            fun eventOn(date: String, x: JSONObject) {
                line(
                    x.optString("time").ifEmpty { "종일" } + "  " + x.optString("title"),
                    tap(
                        "calendar",
                        mapOf(
                            "date" to date,
                            "item" to x.optString("id"),
                            "source" to x.optString("source"),
                            "original" to x.optString("original"),
                        ),
                    ),
                    x.optString("color"),
                )
            }
            fun task(x: JSONObject) {
                line(
                    (if (x.optBoolean("done")) "☑ " else "□ ") +
                        x.optString("title") +
                        " · " +
                        x.optString("priority") +
                        " " +
                        x.optString("due").replace("null", ""),
                    tap("task", mapOf("item" to x.optString("id"))),
                )
            }
            fun progress() {
                v.setViewVisibility(R.id.widget_progress, View.VISIBLE)
                v.setProgressBar(R.id.widget_progress, tasks.size.coerceAtLeast(1), done, false)
            }
            if (kind == 0) {
                val selected = p.getString("day" + id, "")
                val index = cards.indexOfFirst { it.optString("id") == selected }.coerceAtLeast(0)
                if (cards.isEmpty()) line("등록된 디데이가 없어요", tap("dday"))
                else {
                    (cards.drop(index) + cards.take(index)).take(maxRows).forEach(::card)
                    if (cards.size > 1) {
                        if (width < 174) v.setViewVisibility(R.id.widget_heading, View.GONE)
                        v.setViewVisibility(R.id.widget_next, View.VISIBLE)
                        v.setTextViewText(R.id.widget_next, if (width < 174) "다음" else "다음 ›")
                        v.setOnClickPendingIntent(
                            R.id.widget_next,
                            option(1, cards[(index + 1) % cards.size].optString("id")),
                        )
                    }
                }
            }
            if (kind == 1) {
                if (todayEvents.isEmpty())
                    line("오늘 일정이 없어요", tap("calendar", mapOf("date" to today)))
                todayEvents.take(maxRows).forEach { eventOn(today, it) }
                if (todayEvents.size > maxRows) {
                    v.setViewVisibility(R.id.widget_next, View.VISIBLE)
                    v.setTextViewText(R.id.widget_next, "+" + (todayEvents.size - maxRows))
                    v.setOnClickPendingIntent(R.id.widget_next, tap("calendar", mapOf("date" to today)))
                }
            }
            if (kind == 2 || kind == 4) {
                if (kind == 4) {
                    val hero = cards.find { it.optString("id") == day?.optString("hero") }
                    if (hero != null) card(hero) else line("대표 디데이 없음", tap("dday"))
                    if (todayEvents.isEmpty())
                        line("오늘 일정 없음", tap("calendar", mapOf("date" to today)))
                    else todayEvents.take(if (maxRows >= 6) 2 else 1).forEach { eventOn(today, it) }
                }
                if (!currentTasks) line("오늘 할 일 갱신하기", tap("task"))
                else {
                    progress()
                    v.setViewVisibility(R.id.widget_next, View.VISIBLE)
                    v.setTextViewText(R.id.widget_next, "$done/${tasks.size}")
                    v.setOnClickPendingIntent(R.id.widget_next, tap("task"))
                    if (tasks.isEmpty()) line("오늘 할 일이 없어요", tap("task"))
                    tasks.take(if (kind == 2) maxRows else 1).forEach(::task)
                }
            }
            if (showWarningRow)
                line("연결 확인 · 마지막 조회", tap(""))
        }
        m.updateAppWidget(id, v)
    }
}
