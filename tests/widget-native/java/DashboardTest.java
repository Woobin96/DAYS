package com.woobin96.days.widget;

import android.app.Application;
import android.appwidget.*;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import android.widget.ProgressBar;

import com.woobin96.days.R;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAppWidgetManager;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, application=Application.class, qualifiers="ko-rKR")
public class DashboardTest {
    private String text(View v) {
        if(v instanceof TextView)return ((TextView)v).getText().toString()+String.valueOf(v.getContentDescription());
        StringBuilder b=new StringBuilder();
        if(v instanceof ViewGroup){ViewGroup group=(ViewGroup)v;for(int i=0;i<group.getChildCount();i++)b.append(text(group.getChildAt(i)));}
        return b.toString();
    }
    @Test public void portraitMonthUsesAvailableHeightAndKeepsPrivacyPerWidget() throws Exception {
        Application app = RuntimeEnvironment.getApplication();
        WidgetStore store = new WidgetStore(app);
        store.account("month-test");
        Calendar now = Calendar.getInstance(TimeZone.getTimeZone("Asia/Seoul"));
        String month = String.format(Locale.ROOT, "%04d-%02d-", now.get(Calendar.YEAR), now.get(Calendar.MONTH) + 1);
        String date = month + (now.get(Calendar.DAY_OF_MONTH) == 15 ? "16" : "15");
        JSONArray events = new JSONArray();
        for (int i = 1; i <= 6; i++) {
            events.put(new JSONObject().put("id", "event" + i).put("title", "회의" + i)
                .put("from", date).put("to", date).put("time", "10:00"));
        }
        store.publish("month-test", new JSONObject().put("schema", 1).put("today", month + "01")
            .put("until", "9999-01-01").put("from", month + "01").put("to", "9999-01-01")
            .put("events", events).toString());
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        ShadowAppWidgetManager host = shadowOf(manager);
        int first = host.createWidget(MonthWidget.class, R.layout.days_widget_calendar_panel);
        int second = host.createWidget(MonthWidget.class, R.layout.days_widget_calendar_panel);
        android.os.Bundle size = new android.os.Bundle();
        size.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 230);
        size.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 410);
        manager.updateAppWidgetOptions(first, size);
        android.content.SharedPreferences settings = app.getSharedPreferences("days_widget_options", 0);
        settings.edit().putBoolean("hidden" + second, true).apply();
        MonthWidget provider = new MonthWidget();
        provider.onAppWidgetOptionsChanged(app, manager, first, size);
        assertTrue(text(host.getViewFor(first)).contains("회의2"));
        provider.onUpdate(app,manager,new int[]{second});
        assertFalse(text(host.getViewFor(second)).contains("회의1"));
        size.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 272);
        manager.updateAppWidgetOptions(first, size);
        provider.onAppWidgetOptionsChanged(app, manager, first, size);
        assertTrue(text(host.getViewFor(first)).contains("회의1"));
        assertTrue(text(host.getViewFor(first)).contains("그 외"));
        View root = host.getViewFor(first);
        int exact=View.MeasureSpec.EXACTLY;
        root.measure(View.MeasureSpec.makeMeasureSpec(340,exact),View.MeasureSpec.makeMeasureSpec(272,exact));
        root.layout(0,0,340,272);
        ViewGroup grid = root.findViewById(R.id.widget_grid);
        View last=grid.getChildAt(grid.getChildCount()-1).findViewById(R.id.widget_cell_6);
        assertTrue(last.getHeight()>0 && last.getWidth()>0);
        assertTrue(last.performClick());
        android.net.Uri tapped=shadowOf(app).getNextStartedActivity().getData();
        assertEquals("/calendar",tapped.getPath());
        assertTrue(last.getContentDescription().toString().contains(tapped.getQueryParameter("date")));
        assertTrue(root.findViewById(R.id.month_create).performClick());
        android.net.Uri create=shadowOf(app).getNextStartedActivity().getData();
        assertEquals("create",create.getQueryParameter("widgetAction"));
        assertTrue(create.getQueryParameter("date").startsWith(month));
        assertTrue(store.valid(create.getQueryParameter("widgetOwner")));
        AppWidgetProviderInfo info = new AppWidgetProviderInfo();
        info.provider = new android.content.ComponentName(app, MonthWidget.class);
        host.addBoundWidget(first,info);
        // Binding replaces Robolectric's previously inflated host view.
        provider.onUpdate(app,manager,new int[]{first});
        for (int[] action : new int[][]{{R.id.widget_next,1},{R.id.widget_next,2},{R.id.widget_prev,1},{R.id.month_today,0}}) {
            assertTrue(host.getViewFor(first).findViewById(action[0]).performClick());
            java.util.List<android.content.Intent> sent = shadowOf(app).getBroadcastIntents();
            android.content.Intent intent = sent.get(sent.size()-1);
            assertEquals(info.provider,intent.getComponent());
            provider.onReceive(app,intent);
            assertEquals(action[1],settings.getInt("month"+first,-1));
            assertFalse(settings.contains("month"+second));
        }
        settings.edit().putInt("month"+first, 1).apply();
        provider.onDeleted(app, new int[]{first});
        assertFalse(settings.contains("month" + first));
        assertTrue(settings.getBoolean("hidden" + second,false));
    }

    @Test public void cachedDataIsSharedAndOldAccountWritesAreRejected() throws Exception {
        Application app=RuntimeEnvironment.getApplication();
        WidgetStore bridge=new WidgetStore(app);
        bridge.account("A");
        SimpleDateFormat f=new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT);
        f.setTimeZone(TimeZone.getTimeZone("Asia/Seoul"));
        String date=f.format(new Date());
        JSONObject item=new JSONObject().put("id","sample").put("title","내 기념일").put("value","D-Day").put("date",date);
        JSONObject event=new JSONObject().put("id","e").put("title","일정 제목").put("from",date).put("to",date);
        JSONObject task=new JSONObject().put("id","t").put("title","할 일 제목").put("done",true).put("due",date);
        JSONObject payload=new JSONObject().put("schema",1).put("today",date).put("until","9999-01-01").put("from",date).put("to","9999-01-01")
           .put("dates",new JSONObject().put(date,new JSONObject().put("hero","sample").put("days",new JSONArray().put(item))))
           .put("tasks",new JSONArray().put(task)).put("events",new JSONArray().put(event));
        bridge.publish("A",payload.toString());
        AppWidgetManager manager=AppWidgetManager.getInstance(app);
        ShadowAppWidgetManager host=shadowOf(manager);
        bridge.friend("A","momo","dark");
        assertEquals(R.layout.days_widget_date_dark, new WidgetTheme(app).getDate());
        int agenda = host.createWidget(TodayWidget.class,R.layout.days_widget_panel);
        android.os.Bundle options = new android.os.Bundle();
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 340);
        manager.updateAppWidgetOptions(agenda,options);
        new TodayWidget().onAppWidgetOptionsChanged(app,manager,agenda,options);
        assertEquals(View.VISIBLE,host.getViewFor(agenda).findViewById(R.id.widget_friend).getVisibility());
        bridge.friend("B","","light");
        assertEquals(R.layout.days_widget_panel_dark, new WidgetTheme(app).getPanel());
        assertEquals("momo",app.getSharedPreferences("days_widget_options",0).getString("friend",""));
        bridge.friend("A","","light");
        assertEquals(0xfffcfaf7, new WidgetTheme(app).getColors().getColor(R.color.days_month_surface));
        new TodayWidget().onUpdate(app,manager,new int[]{agenda});
        assertEquals(View.GONE,host.getViewFor(agenda).findViewById(R.id.widget_friend).getVisibility());
        bridge.friend("A","bit","system");
        assertEquals(R.layout.days_widget_row, new WidgetTheme(app).getRow());
        List<Class<? extends Dashboard>> types=Arrays.asList(DayWidget.class,TodayWidget.class,TaskWidget.class,MonthWidget.class,OverviewWidget.class);
        String[] expected={"내 기념일","일정 제목","할 일 제목","일정 제목","내 기념일"};
        int i=0;
        for(Class<? extends Dashboard> type:types){
            int id=host.createWidget(type,R.layout.days_widget_panel);
            View view=host.getViewFor(id);
            assertTrue(type.getSimpleName(),text(view).contains(expected[i++]));
            if(type==TaskWidget.class)assertEquals(1,((ProgressBar)view.findViewById(R.id.widget_progress)).getProgress());
        }
        int monthId=host.createWidget(MonthWidget.class,R.layout.days_widget_calendar_panel);
        Calendar current=Calendar.getInstance(TimeZone.getTimeZone("Asia/Seoul"));
        for(int[] sample:new int[][]{{2,4},{3,5},{8,6}}){
            int offset=(2026-current.get(Calendar.YEAR))*12+sample[0]-1-current.get(Calendar.MONTH);
            app.getSharedPreferences("days_widget_options",0).edit().putInt("month"+monthId,offset).apply();
            new MonthWidget().onUpdate(app,manager,new int[]{monthId});
            View view=host.getViewFor(monthId);
            assertEquals(sample[1],((ViewGroup)view.findViewById(R.id.widget_grid)).getChildCount());
            assertTrue(text(view).contains(String.format(Locale.ROOT,"2026년 %02d월",sample[0])));
        }
        bridge.failed("A");
        int failed=host.createWidget(DayWidget.class,R.layout.days_widget_panel);
        assertTrue(text(host.getViewFor(failed)).contains("마지막 조회"));
        bridge.account("B");
        assertFalse(app.getSharedPreferences("days_widget_options",0).contains("friend"));
        bridge.publish("A",payload.toString());
        int fresh=host.createWidget(DayWidget.class,R.layout.days_widget_panel);
        assertFalse(text(host.getViewFor(fresh)).contains("내 기념일"));
        bridge.account("");
        int loggedOut=host.createWidget(TaskWidget.class,R.layout.days_widget_panel);
        assertTrue(text(host.getViewFor(loggedOut)).contains("로그인"));
    }
}
