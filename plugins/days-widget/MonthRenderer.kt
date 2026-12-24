package __DAYS_PACKAGE__.widget

import __DAYS_PACKAGE__.R
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.res.Configuration
import android.graphics.*
import android.os.Build
import android.os.Bundle
import android.text.TextPaint
import android.text.TextUtils
import android.util.SizeF
import android.widget.RemoteViews
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt
import org.json.JSONObject

private val dayIds =
    intArrayOf(
        R.id.widget_cell_0,
        R.id.widget_cell_1,
        R.id.widget_cell_2,
        R.id.widget_cell_3,
        R.id.widget_cell_4,
        R.id.widget_cell_5,
        R.id.widget_cell_6,
    )
private val names =
    listOf(
        "JANUARY",
        "FEBRUARY",
        "MARCH",
        "APRIL",
        "MAY",
        "JUNE",
        "JULY",
        "AUGUST",
        "SEPTEMBER",
        "OCTOBER",
        "NOVEMBER",
        "DECEMBER",
    )

internal data class MonthSize(
    val width: Int,
    val height: Int,
    val rows: Int,
    val fontScale: Float,
) {
    val compact = width < 330 || height < 320
    val expanded = width >= 390 && height >= 420
    val inset = if (compact) 6 else if (expanded) 12 else 9
    val top = if (compact) 66 else if (expanded) 78 else 71
    val cellWidth = (width - inset * 2) / 7f
    val cellHeight = (height - top - inset) / rows.toFloat()
    val gap = if (compact) 1f else 1.5f
    val dateHeight = min(if (expanded) 24f else 20f, cellHeight * .48f)
    val dateSize = min((if (expanded) 14f else 12f) * fontScale, dateHeight - 3f).coerceIn(10f, 17f)
    val barSize =
        min(
                (if (expanded) 12f else if (compact) 10f else 11f) * fontScale,
                cellHeight - dateHeight - gap * 3 - 3f,
            )
            .coerceIn(10f, 15f)
    val pitch = barSize + 4f
    val capacity = ((cellHeight - dateHeight - gap * 2) / pitch).toInt().coerceAtLeast(1)
}

private fun measure(c: Context, options: Bundle, rows: Int): MonthSize {
    val config = c.resources.configuration
    val portrait = config.orientation != Configuration.ORIENTATION_LANDSCAPE
    val minWidth = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 340)
    val minHeight = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 360)
    var w =
        if (portrait) minWidth
        else options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, minWidth)
    var h =
        if (portrait) options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, minHeight)
        else minHeight
    if (Build.VERSION.SDK_INT >= 31) {
        @Suppress("DEPRECATION")
        val sizes = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES)
        val closest =
            sizes
                ?.filter { it.width > 0 && it.height > 0 }
                ?.minByOrNull { abs(it.width - w) + abs(it.height - h) }
        if (closest != null) {
            w = closest.width.roundToInt()
            h = closest.height.roundToInt()
        }
    }
    return MonthSize(
        w.coerceIn(276, 1600),
        h.coerceIn(272, 1600),
        rows,
        config.fontScale.coerceIn(1f, 1.35f),
    )
}

private fun blend(color: Int, base: Int, weight: Float): Int {
    fun mix(a: Int, b: Int) = (a * weight + b * (1 - weight)).roundToInt()
    return Color.rgb(
        mix(Color.red(color), Color.red(base)),
        mix(Color.green(color), Color.green(base)),
        mix(Color.blue(color), Color.blue(base)),
    )
}

private data class BarColors(val fill: Int, val stripe: Int, val ink: Int)

internal class MonthPainter(
    private val c: Context,
    private val size: MonthSize,
    private val month: Month,
    private val today: String,
) {
    private val dark =
        c.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK ==
            Configuration.UI_MODE_NIGHT_YES
    private val background = c.getColor(R.color.days_month_surface)
    private val cell = c.getColor(R.color.days_month_cell)
    private val accent = c.getColor(R.color.days_month_accent)
    private val text = c.getColor(R.color.days_month_text)
    private val muted = c.getColor(R.color.days_month_muted)
    private val primary = c.getColor(R.color.days_widget_primary)
    private val sunday = c.getColor(R.color.days_widget_sunday)
    private val saturday = c.getColor(R.color.days_widget_saturday)
    private val current = c.getColor(R.color.days_month_today)
    private val paint = TextPaint(Paint.ANTI_ALIAS_FLAG)
    private val palette = mutableMapOf<String, BarColors>()
    private lateinit var canvas: Canvas

    private fun barColors(value: String): BarColors =
        palette.getOrPut(value) {
            val source = runCatching { Color.parseColor(value) }.getOrDefault(accent)
            val opaque = if (Color.alpha(source) < 64) accent else source
            BarColors(
                blend(opaque, background, if (dark) .25f else .29f),
                blend(opaque, text, .81f),
                blend(opaque, text, if (dark) .12f else .17f),
            )
        }

    private fun box(x: Float, y: Float, w: Float, h: Float, r: Float, color: Int) {
        paint.color = color
        canvas.drawRoundRect(x, y, x + w, y + h, r, r, paint)
    }

    private fun label(
        value: String,
        x: Float,
        center: Float,
        sp: Float,
        color: Int,
        maxWidth: Float,
        align: Paint.Align = Paint.Align.CENTER,
        bold: Boolean = false,
    ) {
        paint.textAlign = align
        paint.color = color
        paint.textSize = sp
        paint.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        val shown = TextUtils.ellipsize(value, paint, maxWidth, TextUtils.TruncateAt.END).toString()
        canvas.drawText(shown, x, center - (paint.ascent() + paint.descent()) / 2, paint)
    }

    private fun weekColor(column: Int) =
        when (column) {
            0 -> sunday
            6 -> saturday
            else -> text
        }

    private fun header(status: String?, friend: Bitmap?, hidden: Boolean) {
        val number = month.key.takeLast(2).toInt()
        val year = month.key.take(4)
        val available = size.width - 192f
        val x = size.inset + 6f
        val icon = if (friend == null || available < 127) 0f else if (size.expanded) 36f else 28f
        val lineWidth = available - x - icon - 16f
        val brand = if (lineWidth >= 112) "DAYS / " + names[number - 1] else "DAYS"
        val split = lineWidth < 83
        val caption =
            if (split) {
                val hint =
                    when (status) {
                        "앱에서 확인" -> "앱 확인"
                        "마지막 조회" -> "캐시"
                        "새로고침" -> "갱신"
                        else -> status
                    }
                if (hint == null) year else "$year $hint"
            } else status ?: brand
        label(
            caption,
            x,
            13f,
            if (size.expanded) 11f else 10f,
            if (status == null) primary else muted,
            lineWidth,
            Paint.Align.LEFT,
            true,
        )
        val title = number.toString() + "월"
        label(
            title,
            x,
            33f,
            if (size.expanded) 23f else 20f,
            text,
            lineWidth,
            Paint.Align.LEFT,
            true,
        )
        val afterTitle = x + paint.measureText(title) + 5
        if (!split)
            label(
                year,
                afterTitle,
                35f,
                12f,
                muted,
                available - afterTitle - icon - 12f,
                Paint.Align.LEFT,
            )
        if (friend != null && icon > 0) {
            val right = available - 15
            canvas.drawBitmap(
                friend,
                null,
                RectF(right - icon, 25 - icon / 2, right, 25 + icon / 2),
                null,
            )
        }
        // The whole month label toggles privacy. Its icon remains visible in both states.
        val eye = available - 6
        paint.color = muted
        canvas.drawOval(eye - 6, 21f, eye + 6, 29f, paint)
        paint.color = background
        canvas.drawCircle(eye, 25f, 2.5f, paint)
        if (hidden) {
            paint.color = muted
            paint.strokeWidth = 2f
            canvas.drawLine(eye - 6, 19f, eye + 6, 31f, paint)
        }
        val y = 25f
        for (i in 0..1) {
            val cx = available + 24 + i * 48
            val dir = if (i == 0) -1 else 1
            paint.color = text
            paint.strokeWidth = 2f
            paint.strokeCap = Paint.Cap.ROUND
            canvas.drawLine(cx - dir * 2, y - 5, cx + dir * 3, y, paint)
            canvas.drawLine(cx + dir * 3, y, cx - dir * 2, y + 5, paint)
        }
        box(available + 100, y - 14, 40f, 28f, 12f, current)
        label("오늘", available + 120, y, 12f, primary, 38f, bold = true)
        val plus = available + 166
        paint.color = accent
        canvas.drawCircle(plus, y, 15f, paint)
        paint.color = Color.rgb(41, 38, 33)
        canvas.drawLine(plus - 6, y, plus + 6, y, paint)
        canvas.drawLine(plus, y - 6, plus, y + 6, paint)
        "일월화수목금토"
            .forEachIndexed { col, day ->
                label(
                    day.toString(),
                    size.inset + (col + .5f) * size.cellWidth,
                    (48 + size.top) / 2f,
                    if (size.expanded) 13f else 11f,
                    if (col in 1..5) muted else weekColor(col),
                    size.cellWidth,
                    bold = true,
                )
            }
    }

    private fun drawWeek(week: Week, row: Int) {
        val top = size.top + row * size.cellHeight
        val gap = size.gap
        val w = size.cellWidth
        week.dates.forEachIndexed { col, date ->
            val left = size.inset + col * w
            val active = date == today
            val outside = !date.startsWith(month.key)
            val holiday = week.bars.any { it.event.holiday && col in it.first..it.last }
            val ink =
                when {
                    active -> primary
                    outside -> muted
                    holiday -> sunday
                    else -> weekColor(col)
                }
            val fill =
                when {
                    active -> current
                    outside -> blend(cell, background, .42f)
                    else -> cell
                }
            box(
                left + gap,
                top + gap,
                w - 2 * gap,
                size.cellHeight - 2 * gap,
                if (size.compact) 6f else 9f,
                fill,
            )
            val excess = week.overflow(col, size.capacity)
            val mid = top + gap + size.dateHeight / 2
            val number = date.takeLast(2).toInt().toString()
            if (excess == 0) {
                label(number, left + w / 2, mid, size.dateSize, ink, w - 4, bold = active)
            } else {
                val count = "+$excess"
                val font = min(size.dateSize, if (w < 48) 11f else 13f)
                label(number, left + gap + 2, mid, font, ink, w * .44f, Paint.Align.LEFT, true)
                val room = w - 2 * gap - 4 - paint.measureText(number)
                paint.textSize = 10f
                val countSize = min(10f, 10f * room / paint.measureText(count))
                label(count, left + w - gap - 2, mid, countSize, muted, room + 1, Paint.Align.RIGHT)
            }
        }
        // Bar coordinates use the same column edges as the background and click grid.
        week.visible(size.capacity).forEach { bar ->
            val colors = barColors(bar.event.color)
            val x = size.inset + bar.first * w + gap + 1
            val right = size.inset + (bar.last + 1) * w - gap - 1
            val y = top + gap + size.dateHeight + bar.lane * size.pitch
            val height = size.pitch - 2
            val cuts = (bar.first + 1..bar.last).filter { week.dates[it].endsWith("-01") }
            val edges = listOf(x) + cuts.map { size.inset + it * w } + right
            edges.zipWithNext().forEach { (start, end) ->
                box(start, y, end - start, height, 3f, colors.fill)
            }
            if (bar.before) box(x, y, 4f, height, 0f, colors.fill)
            if (bar.after) box(right - 4, y, 4f, height, 0f, colors.fill)
            box(x, y, 2.5f, height, 1f, colors.stripe)
            if (bar.after) box(right - 2, y + height / 2 - 2, 2f, 4f, 1f, colors.stripe)
            label(
                bar.event.title,
                x + 4,
                y + height / 2,
                size.barSize,
                colors.ink,
                right - x - 6,
                Paint.Align.LEFT,
            )
        }
    }

    fun draw(status: String?, friend: Bitmap?, hidden: Boolean): Bitmap {
        val display = c.resources.displayMetrics
        // One shared bitmap, bounded below the host's screen-relative bitmap budget.
        val budget = min(1250000.0, display.widthPixels.toDouble() * display.heightPixels)
        val scale =
            min(display.density.toDouble(), sqrt(budget / (size.width * size.height))).toFloat()
        val image =
            Bitmap.createBitmap(
                (size.width * scale).roundToInt().coerceAtLeast(1),
                (size.height * scale).roundToInt().coerceAtLeast(1),
                Bitmap.Config.ARGB_8888,
            )
        canvas = Canvas(image)
        canvas.scale(image.width.toFloat() / size.width, image.height.toFloat() / size.height)
        box(0f, 0f, size.width.toFloat(), size.height.toFloat(), 22f, background)
        header(status, friend, hidden)
        month.weeks.forEachIndexed { row, week -> drawWeek(week, row) }
        return image
    }
}

internal fun monthViews(
    c: Context,
    id: Int,
    data: JSONObject?,
    stale: Boolean,
    options: Bundle,
    today: String,
    option: (Int) -> PendingIntent,
    open: (String, Boolean) -> PendingIntent,
): RemoteViews {
    val settings = prefs(c)
    val signedIn = !settings.getString("owner", "").isNullOrEmpty()
    val hidden = settings.getBoolean("hidden$id", false)
    val source =
        data?.takeIf {
            signedIn && !hidden && it.optString("owner") == settings.getString("owner", "")
        }
    val offset = settings.getInt("month$id", 0)
    val month = monthGrid(today, offset, monthEvents(source))
    val size = measure(c, options, month.weeks.size)
    val status =
        when {
            !signedIn -> "로그인"
            hidden -> "비공개"
            source == null -> "새로고침"
            month.key < source.optString("from").take(7) ||
                month.key >= source.optString("to").take(7) -> "앱에서 확인"
            stale || today >= source.optString("until") -> "마지막 조회"
            else -> null
        }
    val friend =
        if (source != null && size.width >= 319) {
            val events =
                source.optJSONArray("events").objects().filter {
                    it.optString("from") <= today && it.optString("to") >= today
                }
            friendTile(c, friendPose(3, source, today, stale, events))
        } else null
    val views = RemoteViews(c.packageName, R.layout.days_widget_calendar_panel)
    val bitmap =
        MonthPainter(WidgetTheme(c).colors, size, month, today).draw(status, friend, hidden)
    views.setImageViewBitmap(R.id.month_canvas, bitmap)
    fun button(view: Int, description: String, action: PendingIntent) {
        views.setContentDescription(view, description)
        views.setOnClickPendingIntent(view, action)
    }
    val monthTitle = month.key.take(4) + "년 " + month.key.takeLast(2) + "월"
    val privacy = if (hidden) "일정 표시" else "일정 숨기기"
    button(R.id.widget_privacy, "$monthTitle ${status.orEmpty()} · $privacy", option(2))
    button(R.id.widget_prev, "이전 달", option(-1))
    button(R.id.widget_next, "다음 달", option(1))
    button(R.id.month_today, "오늘로 이동", option(0))
    val addDate = if (today.startsWith(month.key)) today else month.key + "-01"
    button(R.id.month_create, "$addDate 일정 추가", open(addDate, true))
    val density = c.resources.displayMetrics.density
    val inset = (size.inset * density).roundToInt()
    views.setViewPadding(
        R.id.widget_grid,
        inset,
        ((size.top - 48) * density).roundToInt(),
        inset,
        inset,
    )
    views.removeAllViews(R.id.widget_grid)
    month.weeks.forEach { week ->
        val row = RemoteViews(c.packageName, R.layout.days_widget_week)
        val shown = week.visible(size.capacity).sortedBy { it.lane }
        week.dates.forEachIndexed { col, date ->
            val visible = shown.filter { col in it.first..it.last }
            val remaining = week.overflow(col, size.capacity)
            val description = buildString {
                if (date == today) append("오늘 ")
                append(date)
                visible.forEach { append(", " + it.event.title.take(48)) }
                if (remaining > 0) append(", 그 외 ${remaining}건")
                append(", 날짜 열기")
            }
            row.setContentDescription(dayIds[col], description)
            row.setOnClickPendingIntent(dayIds[col], open(date, false))
        }
        views.addView(R.id.widget_grid, row)
    }
    return views
}
