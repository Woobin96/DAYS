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
        if(v instanceof TextView)return ((TextView)v).getText().toString();
        StringBuilder b=new StringBuilder();
        if(v instanceof ViewGroup){ViewGroup group=(ViewGroup)v;for(int i=0;i<group.getChildCount();i++)b.append(text(group.getChildAt(i)));}
        return b.toString();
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
        List<Class<? extends Dashboard>> types=Arrays.asList(DayWidget.class,TodayWidget.class,TaskWidget.class,MonthWidget.class,OverviewWidget.class);
        String[] expected={"내 기념일","일정 제목","할 일 제목","•","내 기념일"};
        int i=0;
        for(Class<? extends Dashboard> type:types){
            int id=host.createWidget(type,R.layout.days_widget_panel);
            View view=host.getViewFor(id);
            assertTrue(type.getSimpleName(),text(view).contains(expected[i++]));
            if(type==TaskWidget.class)assertEquals(1,((ProgressBar)view.findViewById(R.id.widget_progress)).getProgress());
        }
        bridge.failed("A");
        int failed=host.createWidget(DayWidget.class,R.layout.days_widget_panel);
        assertTrue(text(host.getViewFor(failed)).contains("마지막 조회"));
        bridge.account("B");
        bridge.publish("A",payload.toString());
        int fresh=host.createWidget(DayWidget.class,R.layout.days_widget_panel);
        assertFalse(text(host.getViewFor(fresh)).contains("내 기념일"));
        bridge.account("");
        int loggedOut=host.createWidget(TaskWidget.class,R.layout.days_widget_panel);
        assertTrue(text(host.getViewFor(loggedOut)).contains("로그인"));
    }
}
