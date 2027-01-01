import test from "node:test";
import assert from "node:assert/strict";
import { monthDays } from "../src/services/calendar/dates.ts";
import { gridMetrics, monthParts } from "../src/services/calendar/grid.ts";
import { weeks } from "../src/services/calendar/layout.ts";
import { encodeSources, eventSource, readSources } from "../src/services/calendar/filters.ts";

test("CAL-002 legacy, mixed, paired and reset filters", () => {
  for (const type of ["DAYS","Google Calendar","Task","커플","D-Day"])
    assert.deepEqual(readSources(type),[type]);
  assert.equal(encodeSources(readSources("커플",false),false),"전체");
  assert.equal(eventSource(readSources("D-Day|Task")),"");
  assert.equal(eventSource(readSources("DAYS|Task")),"DAYS");
  assert.equal(eventSource(readSources("Google Calendar|DAYS")),"전체");
  assert.equal(encodeSources(readSources("Task|DAYS"),true),"DAYS|Task");
  assert.equal(encodeSources(readSources("bad"),true),"전체");
});

test("CAL-005..008 4/5/6 equal weeks fit measured area, enlarged text scrolls", () => {
  for(const [month,count] of [["2026-02-01",4],["2027-02-01",5],["2027-01-01",6]]){
    assert.equal(monthDays(month).length,count*7);
    for(const spacing of ["normal","dense","wide"]){
      const {header,date,step,height,capacity}=gridMetrics(510,count,1,spacing);
      assert.ok(header+height*count+2<=510);
      assert.ok(date+step*capacity<height);
      assert.ok(capacity>=2);
      assert.ok(gridMetrics(300,count,1.5,spacing).height*count>300);
    }
  }
});

test("CAL-009..011 overflow reserves only affected cells and preserves spans",()=>{
 const days=["a","b","c","d","e","f","g"];
 const event=id=>({id,sourceId:"local"});
 const span=event("span");
 const [week]=weeks(days,{a:[span,event(1),event(2),event(3)],b:[span,event(4),event(5)]},3,true);
 assert.deepEqual(week.hidden,[2,0,0,0,0,0,0]);
 assert.equal(week.bars[0].right,1);
 assert.equal(week.bars.filter(x=>x.left===0).length,2);
});

test("Month boundary paint follows the displayed year and month, never the device date", () => {
  const dates = monthDays("2027-01-02").slice(0, 7);
  assert.deepEqual(monthParts(dates, 2, 6, "2027-01"), [
    { outside: true, days: 3 }, { outside: false, days: 2 },
  ]);
  assert.deepEqual(monthParts(dates, 2, 6, "2026-12"), [
    { outside: false, days: 3 }, { outside: true, days: 2 },
  ]);
  assert.deepEqual(monthParts(dates, 4, 4, "2027-01"), [{ outside: true, days: 1 }]);
  assert.deepEqual(monthParts(dates, 5, 6, "2026-01"), [{ outside: true, days: 2 }]);
  assert.deepEqual(monthParts(dates, 0, 6), [{ outside: false, days: 7 }]);
});

test("A mixed-month bar keeps its original event, lane, count and one touch target", () => {
  const dates = monthDays("2026-12-15", 1).slice(-7);
  const event = { id: "trip", sourceId: "personal", color: "blue" };
  const byDay = Object.fromEntries(dates.map(d => [d, [event]]));
  const [week] = weeks(dates, byDay, 2, true);
  assert.equal(week.bars.length, 1);
  const [bar] = week.bars;
  assert.deepEqual(monthParts(dates, bar.left, bar.right, "2026-12"), [
    { outside: false, days: 4 }, { outside: true, days: 3 },
  ]);
  assert.equal(bar.lane, 0);
  assert.equal(bar.event, event);
  assert.ok(week.hidden.every(n => n === 0));
  assert.ok(dates.every(d => byDay[d][0] === event));
});
