package __DAYS_PACKAGE__.widget

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.Locale
import java.util.TimeZone
import org.json.JSONObject

internal data class MonthEvent(
    val key: String,
    val title: String,
    val color: String,
    val from: String,
    val to: String,
    val start: Long,
    val end: Long,
    val holiday: Boolean = false,
    val dday: Boolean = false,
) {
    val priority
        get() = start == Long.MIN_VALUE || from != to
}

internal data class Bar(
    val event: MonthEvent,
    val first: Int,
    val last: Int,
    val lane: Int,
    val before: Boolean,
    val after: Boolean,
)

internal data class Week(val dates: List<String>, val bars: List<Bar>) {
    fun overflow(column: Int, capacity: Int) =
        (bars.count { column in it.first..it.last } - capacity).coerceAtLeast(0)

    // A long event can outlast a shorter one above it. Reclaim empty slots only
    // for otherwise hidden bars, keeping every fully visible bar connected.
    fun visible(capacity: Int): List<Bar> {
        val free = Array(capacity) { BooleanArray(7) { true } }
        val result = mutableListOf<Bar>()
        for (bar in bars) if (bar.lane < capacity) {
            result.add(bar)
            for (day in bar.first..bar.last) free[bar.lane][day] = false
        }
        for (bar in bars) if (bar.lane >= capacity) {
            var day = bar.first
            while (day <= bar.last) {
                val lane = free.indexOfFirst { it[day] }
                if (lane < 0) {
                    day++
                    continue
                }
                val first = day
                while (day <= bar.last && free[lane][day]) free[lane][day++] = false
                result.add(
                    bar.copy(
                        first = first,
                        last = day - 1,
                        lane = lane,
                        before = bar.before || first > bar.first,
                        after = bar.after || day <= bar.last,
                    )
                )
            }
        }
        return result
    }
}

internal data class Month(val key: String, val weeks: List<Week>)

private val order =
    compareByDescending<MonthEvent> { it.priority }
        .thenBy { it.from }
        .thenBy { it.start }
        .thenBy { it.to }
        .thenBy { it.end }
        .thenBy { it.title }
        .thenBy { it.key }

// Day keys are civil dates. Use UTC for calendar arithmetic only, independent of DST and locale.
internal fun monthGrid(today: String, offset: Int, items: List<MonthEvent>): Month {
    val utc = TimeZone.getTimeZone("UTC")
    val calendar =
        GregorianCalendar(utc, Locale.ROOT).apply {
            clear()
            set(today.take(4).toInt(), today.substring(5, 7).toInt() - 1, 1)
            add(Calendar.MONTH, offset)
        }
    val format = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { timeZone = utc }
    val month = format.format(calendar.time).take(7)
    val leading = calendar.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY
    val weeks = (leading + calendar.getActualMaximum(Calendar.DAY_OF_MONTH) + 6) / 7
    calendar.add(Calendar.DAY_OF_MONTH, -leading)
    val dates =
        List(weeks * 7) {
            format.format(calendar.time).also { calendar.add(Calendar.DAY_OF_MONTH, 1) }
        }
    val events =
        items.filter { it.to >= dates.first() && it.from <= dates.last() }.sortedWith(order)
    var previous = emptyMap<String, Int>()
    val rows =
        dates.chunked(7).map { week ->
            val bars = mutableListOf<Bar>()
            val lanes = mutableListOf<Int>()
            val continuing = mutableMapOf<String, Int>()
            val relevant = events.filter { it.to >= week.first() && it.from <= week.last() }
            for (event in relevant) {
                val first = week.indexOfFirst { it >= event.from }
                val last = week.indexOfLast { it <= event.to }
                if (first < 0 || last < first) continue
                val mask = ((1 shl (last - first + 1)) - 1) shl first
                // Retain last week's lane when compact packing still permits it.
                val prior = previous[event.key]
                val lane =
                    if (prior != null && prior < lanes.size && lanes[prior] and mask == 0) prior
                    else
                        lanes
                            .indexOfFirst { it and mask == 0 }
                            .let { if (it < 0) lanes.size else it }
                if (lane == lanes.size) lanes.add(0)
                lanes[lane] = lanes[lane] or mask
                val after = event.to > week.last()
                if (after) continuing[event.key] = lane
                bars.add(Bar(event, first, last, lane, event.from < week.first(), after))
            }
            previous = continuing
            Week(week, bars)
        }
    return Month(month, rows)
}

internal fun monthEvents(data: JSONObject?): List<MonthEvent> {
    if (data == null) return emptyList()
    val result = mutableListOf<MonthEvent>()
    val dateKey = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")
    for (field in listOf("events", "calendarDays")) {
        val list = data.optJSONArray(field) ?: continue
        val milestone = field == "calendarDays"
        for (i in 0 until list.length()) {
            val row = list.optJSONObject(i) ?: continue
            val from = row.optString(if (milestone) "date" else "from")
            val to = if (milestone) from else row.optString("to")
            if (!dateKey.matches(from) || !dateKey.matches(to) || to < from) continue
            val start = row.optLong("startMs", Long.MIN_VALUE)
            val end = row.optLong("endMs", Long.MIN_VALUE)
            if (start != Long.MIN_VALUE && end <= start) continue
            val key =
                listOf(
                        field,
                        row.optString("source"),
                        row.optString("id"),
                        row.optString("original"),
                        from,
                    )
                    .joinToString("\u0000")
            val title =
                row.optString("title").replace('\n', ' ').replace('\r', ' ').trim().ifEmpty {
                    "(제목 없음)"
                }
            result.add(
                MonthEvent(
                    key,
                    title,
                    row.optString("color"),
                    from,
                    to,
                    start,
                    end,
                    row.optBoolean("holiday"),
                    milestone,
                )
            )
        }
    }
    return result
}
