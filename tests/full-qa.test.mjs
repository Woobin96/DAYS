import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { indexEvents, weeks } from "../src/services/calendar/layout.ts";
import { eventDays } from "../src/services/dashboard.ts";
import { blank } from "../src/services/task/model.ts";
import { validateTask } from "../src/services/task/logic.ts";
import { indexRoutine } from "../src/services/routine/model.ts";

test("invalid civil timestamps never overflow into another month", () => {
  const e = { allDay: false, startsAt: "2024-02-30T01:00:00Z", endsAt: "2024-03-02T01:00:00Z" };
  assert.equal(eventDays(e, "UTC"), null);
  assert.equal(eventDays({ ...e, startsAt: "2024-02-29T00:00:00Z", endsAt: "2024-02-30T00:00:00Z" }, "UTC"), null);
  assert.deepEqual(eventDays({ ...e, startsAt: "2024-02-29T23:00:00-05:00" }, "UTC"),
    { first: "2024-03-01", last: "2024-03-02" });
});

test("task validation separates invalid timezone from DST gaps", () => {
  const task = { ...blank("Invalid/Zone", "2024-03-01"), title: "A", due_time: "10:00" };
  assert.match(validateTask(task), /시간대 설정/);
  task.timezone = "America/New_York";
  assert.equal(validateTask(task), undefined);
  assert.match(validateTask({ ...task, due_date: "2024-03-10", due_time: "02:30" }), /존재하지/);
});

test("routine replays cannot roll back either person's revision or a later undo", () => {
  const day = "2024-03-01";
  const logs = [
    { mine: true, day, amount: 1, revision: 2 },
    { mine: true, day, amount: 0, revision: 1 },
    { mine: false, day, amount: 0, revision: 4 },
    { mine: false, day, amount: 1, revision: 3 },
  ];
  for (const rows of [logs, [...logs].reverse()]) {
    const pair = indexRoutine({ logs: rows }).byDay.get(day);
    assert.equal(pair.mine.amount, 1);
    assert.equal(pair.partner.amount, 0);
  }
});

// Run the provider's actual range factory in isolation, with no credentials or SDK.
test("failed Google reads reject, evict the failed request and allow a shared retry", async () => {
  const source = readFileSync(new URL("../src/features/google/Store.tsx", import.meta.url), "utf8");
  const file = ts.createSourceFile("Store.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let factory;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === "range" &&
        ts.isCallExpression(node.initializer) && node.initializer.expression.getText(file) === "useMemo")
      factory = node.initializer.arguments[0].getText(file);
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.ok(factory);
  const { outputText } = ts.transpileModule("const make = " + factory + ";", {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  });
  const state = { connection: { id: "mock" }, calendars: [{ selected: true }] };
  let reads = 0;
  const errors = [];
  const cached = async () => {
    if (++reads === 1) throw Error("network");
    return [{ id: "fresh" }];
  };
  const range = Function("state", "cached", "reason", "uid", "fail", "live", "current",
    outputText + "\nreturn make();")(state, cached, e => e.message, "A",
      code => errors.push(code), { current: true }, { current: state });
  const read = () => range("2024-03-01", "2024-04-01");
  await assert.rejects(read(), /network/);
  assert.deepEqual(errors, ["network"]);
  const retry = read();
  assert.equal(read(), retry);
  assert.deepEqual(await retry, [{ id: "fresh" }]);
  assert.equal(reads, 2);
});

test("deleted rows never enter calendar day buckets", () => {
  const date = "2026-12-21";
  const row = { id: "deleted", deletedAt: "x", sourceId: "days", title: "A", master: {},
    startsAt: date, endsAt: "2026-12-25", allDay: true };
  assert.deepEqual(indexEvents([row], [date], "UTC").byDay[date], []);
});

test("calendar preserves distinct cross-source ids and collapses exact replays", () => {
  const date = "2026-12-21";
  const e = { id: "id", sourceId: "days", title: "A", master: {}, originalDay: date,
    startsAt: date, endsAt: "2026-12-25", allDay: true };
  const rows = [e, { ...e, sourceId: "kr", google: { calendar: "kr" } }, e,
    { ...e, id: "deleted", deletedAt: "x" }];
  const { byDay } = indexEvents(rows, [date], "UTC");
  assert.deepEqual(byDay[date].map(x => x.sourceId), ["days", "kr"]);
  const [week] = weeks([date], byDay, 3);
  assert.deepEqual(week.bars.map(x => x.event.sourceId), ["days", "kr"]);
  assert.deepEqual(week.hidden, [0]);
});
