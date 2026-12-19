package com.woobin96.days.widget;

import android.app.Activity;
import android.app.Application;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.TextClock;

import com.woobin96.days.R;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAppWidgetManager;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, application = Application.class, qualifiers = "ko-rKR")
public class DaysDateWidgetTest {
    @Test public void twoInstancesRenderAndOpenOnlyTheAppRoot() {
        Application app = RuntimeEnvironment.getApplication();
        assertEquals(0xffffffff, app.getColor(R.color.days_widget_surface));
        assertEquals(0xffc45520, app.getColor(R.color.days_widget_primary));
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        ShadowAppWidgetManager host = shadowOf(manager);
        int[] ids = host.createWidgets(DaysDateWidget.class, R.layout.days_widget_date, 2);
        assertNotEquals(ids[0], ids[1]);
        // TextClock starts only after a visible host attaches its RemoteViews.
        Activity launcher = Robolectric.buildActivity(Activity.class).setup().get();
        for (int id : ids) {
            new DaysDateWidget().onAppWidgetOptionsChanged(app, manager, id, new Bundle());
            ViewGroup panel = host.getViewFor(id).findViewById(android.R.id.background);
            launcher.setContentView(panel);
            TextClock date = (TextClock) panel.getChildAt(1);
            TextClock weekday = (TextClock) panel.getChildAt(2);
            // ShadowAppWidgetManager has no launcher window visibility callbacks.
            date.onVisibilityAggregated(true);
            weekday.onVisibilityAggregated(true);
            assertEquals("Asia/Seoul", date.getTimeZone());
            assertEquals(date.getTimeZone(), weekday.getTimeZone());
            assertEquals("M월 d일", date.getFormat24Hour().toString());
            assertEquals("EEEE", weekday.getFormat12Hour().toString());
            assertTrue("date = " + date.getText(), date.getText().toString().contains("월"));
            assertTrue("weekday = " + weekday.getText(), weekday.getText().toString().endsWith("요일"));
            assertTrue(panel.performClick());
            Intent intent = shadowOf(app).getNextStartedActivity();
            assertNotNull(intent);
            assertEquals(app.getPackageName() + ".MainActivity", intent.getComponent().getClassName());
            assertEquals("days:///", intent.getDataString());
            assertEquals(Intent.ACTION_VIEW, intent.getAction());
            assertNull(intent.getExtras());
        }
    }

    @Test @Config(qualifiers = "ko-rKR-night")
    public void nightPaletteUsesDaysColors() {
        Application app = RuntimeEnvironment.getApplication();
        assertEquals(0xff24272d, app.getColor(R.color.days_widget_surface));
        assertEquals(0xffff9355, app.getColor(R.color.days_widget_primary));
    }
}
