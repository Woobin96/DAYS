package __DAYS_PACKAGE__.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.RemoteViews
import __DAYS_PACKAGE__.MainActivity
import __DAYS_PACKAGE__.R

/** The launcher runs the TextClocks. No React context, session or background job is needed. */
class DaysDateWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(context, manager, it) }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        manager: AppWidgetManager,
        id: Int,
        options: Bundle
    ) {
        render(context, manager, id)
    }

    private fun render(context: Context, manager: AppWidgetManager, id: Int) {
        val open = Intent(Intent.ACTION_VIEW, Uri.parse("__DAYS_SCHEME__:///"), context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val tap = PendingIntent.getActivity(
            context, id, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val views = RemoteViews(context.packageName, WidgetTheme(context).date)
        val size = manager.getAppWidgetOptions(id)
        renderFriend(context, views,
            size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT) >= 144 &&
            size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= 110, FriendPose.IDLE)
        views.setOnClickPendingIntent(android.R.id.background, tap)
        manager.updateAppWidget(id, views)
    }
}
