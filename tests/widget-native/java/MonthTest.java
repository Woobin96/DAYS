package com.woobin96.days.widget;

import android.app.Application;
import android.graphics.Bitmap;
import com.woobin96.days.R;
import java.io.File;
import java.io.FileOutputStream;
import java.util.*;
import org.json.*;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, application=Application.class, qualifiers="ko-rKR-xhdpi")
public class MonthTest {
    private MonthEvent bar(String name, String start, String end, String color) {
        return new MonthEvent(name, name, color, start, end, Long.MIN_VALUE, Long.MIN_VALUE, name.equals("성탄절"), false);
    }

    @Test public void sundayEdgesAndLeapDays() {
        Month leap=MonthKt.monthGrid("2024-02-29",0,Collections.emptyList());
        assertEquals("2024-01-28",leap.getWeeks().get(0).getDates().get(0));
        assertEquals("2024-03-02",leap.getWeeks().get(4).getDates().get(6));
        Month january=MonthKt.monthGrid("2026-12-31",1,Collections.emptyList());
        assertEquals("2026-12-27",january.getWeeks().get(0).getDates().get(0));
        assertEquals("2027-01",january.getKey());
        Set<String> keys=new HashSet<>();
        for (Week week:january.getWeeks())keys.addAll(week.getDates());
        assertEquals(january.getWeeks().size()*7,keys.size());
    }

    @Test public void stableLanesAndDailyOverflow() {
        List<MonthEvent> items=Arrays.asList(
            bar("휴가","2026-12-21","2026-12-24","#efae71"),
            bar("서류 심사","2026-12-21","2026-12-23","#6199cd"),
            bar("여행","2026-12-23","2026-12-24","#479978"),
            bar("기념일","2026-12-25","2026-12-25","")
        );
        Month month=MonthKt.monthGrid("2026-12-01",0,items);
        Collections.reverse(items);
        assertEquals(month,MonthKt.monthGrid("2026-12-01",0,items));
        Week week=month.getWeeks().get(3);
        assertEquals(1,week.overflow(1,1));
        assertEquals(2,week.overflow(3,1));
        assertEquals(1,week.overflow(4,1));
        assertEquals("휴가",week.visible(1).stream().filter(b -> b.getFirst()==4).findFirst().get().getEvent().getTitle());
        assertEquals(0,week.overflow(4,2));
        for(int limit=1;limit<=3;limit++)for(int col=0;col<7;col++){
            final int day=col;
            long actual=week.visible(limit).stream().filter(b->b.getFirst()<=day&&day<=b.getLast()).count();
            long total=week.getBars().stream().filter(b->b.getFirst()<=day&&day<=b.getLast()).count();
            assertEquals(total,actual+week.overflow(day,limit));
        }
        assertEquals(0,week.overflow(5,1));
        assertEquals(0,week.getBars().get(3).getLane());
        for (int column=0;column<7;column++){
            Set<Integer> lanes=new HashSet<>();
            for(Bar b:week.getBars())if(b.getFirst()<=column&&column<=b.getLast())assertTrue(lanes.add(b.getLane()));
        }
    }

    @Test public void crossingWeeksAndYears() {
        Month grid=MonthKt.monthGrid("2026-12-01",0,Collections.singletonList(
            bar("연휴","2026-12-26","2027-01-06","bad")));
        Bar first=grid.getWeeks().get(3).getBars().get(0);
        Bar last=grid.getWeeks().get(4).getBars().get(0);
        assertEquals(6,first.getFirst());
        assertTrue(first.getAfter());
        assertTrue(last.getBefore());
        assertTrue(last.getAfter());
        assertEquals(first.getLane(),last.getLane());
        assertEquals(0,last.getFirst());
        assertEquals(6,last.getLast());
    }

    @Test public void responsiveBudget() {
        for(int rows=4;rows<=6;rows++){
            int previous=0;
            for(int height:new int[]{272,360,480,720}){
                MonthSize size=new MonthSize(340,height,rows,1.35f);
                assertTrue(size.getCapacity()>=1);
                assertTrue(size.getCapacity()>=previous);
                assertTrue(size.getBarSize()>=10f);
                assertTrue(size.getDateHeight()+size.getPitch()*size.getCapacity()<=size.getCellHeight());
                previous=size.getCapacity();
            }
        }
    }

    @Test public void systemThemeAndCharacterSheets() {
        Application app=RuntimeEnvironment.getApplication();
        WidgetStore store=new WidgetStore(app);
        store.account("sample");
        for(String id:Arrays.asList("momo","dubu","bini","bam","pipi","peng","foxy","mung","bit","phoenix","draco","ghosty")){
            store.friend("sample",id,"system");
            for(FriendPose pose:FriendPose.values()){
                Bitmap tile=DashboardKt.friendTile(app,pose);
                assertNotNull(id,tile);
                assertEquals(96,tile.getWidth());
                assertEquals(tile.getWidth(),tile.getHeight());
            }
        }
        RuntimeEnvironment.setQualifiers("+night");
        assertEquals(0xff15171b,new WidgetTheme(app).getColors().getColor(R.color.days_month_surface));
        store.friend("sample","","light");
        assertNull(DashboardKt.friendTile(app,FriendPose.IDLE));
        assertEquals(0xfffcfaf7,new WidgetTheme(app).getColors().getColor(R.color.days_month_surface));
        RuntimeEnvironment.setQualifiers("+notnight");
        store.friend("sample","bit","dark");
        assertEquals(0xff15171b,new WidgetTheme(app).getColors().getColor(R.color.days_month_surface));
        store.account("");
        assertNull(DashboardKt.friendTile(app,FriendPose.IDLE));
    }

    @Test public void displayFlagsAndInvalidRanges() throws Exception {
        JSONObject holiday=new JSONObject().put("id","h").put("from","2026-12-25").put("to","2026-12-25").put("holiday",true);
        JSONObject invalid=new JSONObject().put("from","2026-12-22").put("to","2026-12-21");
        JSONObject dday=new JSONObject().put("id","d").put("date","2026-12-20").put("title","기념일");
        JSONObject data=new JSONObject().put("events",new JSONArray().put(holiday).put(invalid))
            .put("calendarDays",new JSONArray().put(dday));
        List<MonthEvent> events=MonthKt.monthEvents(data);
        assertEquals(2,events.size());
        assertTrue(events.get(0).getHoliday());
        assertEquals("(제목 없음)",events.get(0).getTitle());
        assertTrue(events.get(1).getDday());
        assertEquals("기념일",events.get(1).getTitle());
    }

    @Test @GraphicsMode(GraphicsMode.Mode.NATIVE)
    public void samplePreview() throws Exception {
        Application app=RuntimeEnvironment.getApplication();
        WidgetStore store=new WidgetStore(app);
        store.account("preview");
        List<MonthEvent> sample=Arrays.asList(
            bar("친구와 여행","2026-11-30","2026-12-02","#55A99D"),
            bar("필라테스","2026-12-03","2026-12-03","#B499ED"),
            bar("전시","2026-12-05","2026-12-05","#F4AE53"),
            bar("기획안 작성","2026-12-07","2026-12-09","#74A9F5"),
            bar("회의","2026-12-08","2026-12-08","#F58670"),
            bar("산책","2026-12-09","2026-12-09","#65C397"),
            bar("가족 모임","2026-12-11","2026-12-12","#FF9355"),
            bar("독서","2026-12-13","2026-12-13","#E484A8"),
            bar("워크숍","2026-12-16","2026-12-17","#A488DE"),
            bar("요가","2026-12-16","2026-12-16","#8AC7FF"),
            bar("영화","2026-12-19","2026-12-19","#58A5CC"),
            bar("겨울 휴가","2026-12-21","2026-12-24","#F79450"),
            bar("서류 심사","2026-12-21","2026-12-23","#60A5FF"),
            bar("여행","2026-12-23","2026-12-24","#B185E9"),
            bar("성탄절","2026-12-25","2026-12-25","#F87579"),
            bar("공연","2026-12-27","2026-12-27","#6EC8AE"),
            bar("한 해 돌아보기","2026-12-29","2026-12-31","#8B98E5")
        );
        Month grid=MonthKt.monthGrid("2026-12-16",0,sample);
        for(String mode:Arrays.asList("light","dark")){
            store.friend("preview","momo",mode);
            MonthSize size=new MonthSize(380,400,grid.getWeeks().size(),1f);
            Bitmap bitmap=new MonthPainter(new WidgetTheme(app).getColors(),size,grid,"2026-12-16")
                .draw(null,DashboardKt.friendTile(app,FriendPose.IDLE),false);
            assertTrue(bitmap.getByteCount()<=5_100_000);
            assertTrue(bitmap.getWidth()>=380);
            File file=new File("build/month-"+mode+".png");
            try(FileOutputStream out=new FileOutputStream(file)){
                assertTrue(bitmap.compress(Bitmap.CompressFormat.PNG,100,out));
            }
        }
        Month six=MonthKt.monthGrid("2026-08-01",0,Collections.singletonList(
            bar("긴 일정 🎂 & 여름 휴가","2026-08-29","2026-08-31","invalid")));
        for(int[] box:new int[][]{{276,272},{480,640},{1200,950}}){
            Bitmap bitmap=new MonthPainter(app,new MonthSize(box[0],box[1],6,1.35f),six,"2026-08-30")
                .draw("마지막 조회",DashboardKt.friendTile(app,FriendPose.OFFLINE),false);
            assertTrue(bitmap.getByteCount()<=5_100_000);
            try(FileOutputStream out=new FileOutputStream("build/month-"+box[0]+".png")){
                assertTrue(bitmap.compress(Bitmap.CompressFormat.PNG,100,out));
            }
        }
    }
}
