import assert from "node:assert/strict";

export async function routineQA({ db, q, as, a, b, c, pair_id }) {
  const call = async (account, action, p = {}) =>
    (
      await q("select days_routine($1,$2) result", [action, { account, ...p }])
    )[0].result;
  const { today, yesterday, tomorrow } = (
    await q(
      "select d::text today,(d-1)::text yesterday,(d+1)::text tomorrow from (select (now() at time zone 'Asia/Seoul')::date d) i",
    )
  )[0];
  const payload = {
    title: "물",
    category: "건강",
    icon: "💧",
    color: "blue",
    start_day: yesterday,
    goal: 3,
    days: [0, 1, 2, 3, 4, 5, 6],
    slot: "10:30",
    remind: true,
  };
  const push = async (id) => {
    await db.exec("reset role;set role service_role");
    const rows = (await q("select days_routine_sources($1) n", [id]))[0].n;
    await as(id);
    return rows.filter((x) => x.item.due_date === today);
  };
  await db.exec("set role anon");
  await assert.rejects(call(a, "read"));
  await as(a);
  await assert.rejects(q("select * from days_private.routines"));
  await assert.rejects(q("select days_routine_sources($1)", [a]));
  await assert.rejects(call(b, "read"));
  await assert.rejects(call(a, "create", { ...payload, goal: 0 }));
  await assert.rejects(call(a, "create", { ...payload, days: [] }));
  const id = await call(a, "create", payload);
  const item = { id, revision: 1 };
  const mark = { ...item, day: today, amount: 3, expected: 0 };
  assert.equal((await push(a))[0].item.due_time, "10:30");
  await assert.rejects(call(a, "mark", { ...mark, amount: 4 }));
  await assert.rejects(call(a, "mark", { ...mark, day: tomorrow }));
  await call(a, "mark", { ...mark, day: yesterday });
  await call(a, "mark", mark);
  assert.equal((await push(a)).length, 0);
  await assert.rejects(call(a, "mark", mark));
  await call(a, "mark", { ...mark, expected: 1, amount: 0 });
  await call(a, "edit", { ...payload, ...item, goal: 5 });
  const row = (await call(a, "read"))[0];
  assert.deepEqual(
    row.periods.map((r) => r.goal),
    [5, 3],
  );
  assert.equal(row.periods[0].effective, tomorrow);
  assert.equal(row.logs.length, 2);
  await assert.rejects(call(a, "pause", item));
  for (const op of ["pause", "resume", "archive", "restore"]) {
    item.revision++;
    await call(a, op, item);
    assert.equal(
      (await push(a)).length,
      Number(["resume", "restore"].includes(op)),
    );
  }
  await as(b);
  assert.deepEqual(await call(b, "read"), []);
  await assert.rejects(call(b, "mark", mark));
  await as(a);
  item.revision++;
  await assert.rejects(call(a, "delete", item));
  await call(a, "delete", { ...item, confirm: "delete-history" });
  const shared = await call(a, "create", { ...payload, pair_id });
  const log = { ...mark, id: shared, pair_id };
  await call(a, "mark", log);
  await as(c);
  await assert.rejects(call(c, "mark", log));
  await assert.rejects(call(c, "create", { ...payload, pair_id }));
  assert.deepEqual(await call(c, "read"), []);
  await as(b);
  await assert.rejects(call(b, "edit", { ...payload, ...log }));
  await assert.rejects(call(b, "mark", { ...log, user_id: a }));
  assert.equal((await call(b, "read"))[0].logs[0].mine, false);
  await call(b, "mark", log);
  const both = (await call(b, "read"))[0].logs;
  assert.equal(both.length, 2);
  assert.equal(both.filter((l) => l.mine).length, 1);
  await call(b, "mark", { ...log, amount: 1, expected: 1 });
  assert.equal((await call(b, "read"))[0].logs.find((l) => !l.mine).amount, 3);
  await call(b, "subscribe", { ...log, remind: true });
  assert.equal((await push(b)).length, 1);
  return async () => {
    assert.deepEqual(await call(b, "read"), []);
    await assert.rejects(call(b, "mark", { ...log, revision: 2, expected: 2 }));
    assert.equal((await push(b)).length, 0);
    await as(a);
    assert.deepEqual(await call(a, "read"), []);
    await as(b);
    console.log(
      "PASS routine SQL lifecycle, privacy, conflicts, pair logs, push and disconnect",
    );
  };
}
