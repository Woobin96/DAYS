// Optional isolated SQL test. Install @electric-sql/pglite in a disposable test directory.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = createRequire(
  resolve(process.argv[2] ?? ".", "package.json"),
)("@electric-sql/pglite");
const db = new PGlite();
const a = "00000000-0000-4000-8000-000000000001",
  b = "00000000-0000-4000-8000-000000000002";
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const migrate = (f) =>
  db.exec(
    readFileSync(
      new URL("../../supabase/migrations/" + f + ".sql", import.meta.url),
      "utf8",
    ),
  );
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('app.sid'))$$;`);
for (const f of [
  "202612150001_profiles",
  "202612160002_tasks",
  "202612230001_days_friends",
])
  await migrate(f);
await db.exec(`insert into auth.users values ('${a}',null),('${b}',null);
insert into auth.sessions values ('${a}','${a}',null),('${b}','${b}',null);
insert into task_items(user_id,id,title,completed_at) select '${b}',gen_random_uuid(),'before',now() from generate_series(1,51);
update profiles set character_id='momo' where id='${a}'`);
const migration = "202612240001_secret_friends";
const checks = Array.from(
  readFileSync(
    new URL("../../docs/SECRET_FRIENDS.md", import.meta.url),
    "utf8",
  ).matchAll(/```sql([\s\S]*?)```/g),
  (m) => m[1],
);
assert.equal(checks.length, 3);
await db.exec(checks[0]);
await db.exec(checks[1]);
await migrate(migration);
assert.equal(Number((await db.exec(checks[2])).at(-1).rows[0].mismatches), 0);
const login = (id) =>
  db.exec(`set role authenticated; set app.uid='${id}';set app.sid='${id}'`);
const collection = async (id) =>
  (await q("select days_friend_collection($1) c", [id]))[0].c;
await login(a);
await assert.rejects(
  q("select days_friend_retry_task($1,$2,1,'save',null,$3)", [
    b,
    a,
    { completed_at: "2026-12-24" },
  ]),
  (e) => e.code === "42501",
);
assert.equal((await collection(a)).count, 0);
assert.equal(await collection(b), null);
assert.deepEqual(await q("select * from friend_unlocks"), []);
assert.deepEqual(await q("select * from friend_task_completions"), []);
for (const sql of [
  "update profiles set character_id='phoenix'",
  "update friend_unlocks set unlock_threshold=1",
  "delete from friend_task_completions",
  "insert into friend_task_completions default values",
  "insert into friend_unlocks default values",
  "select days_private.award_friends('" + a + "')",
])
  await assert.rejects(q(sql), (e) => e.code === "42501");
const add = async () =>
  (
    await q(
      "insert into task_items (id,user_id,title,due_date) values (gen_random_uuid(),$1,'task','2026-01-01') returning id",
      [a],
    )
  )[0].id;
const id = await add();
await q("update task_items set title='edit' where id=$1", [id]);
await q(
  "insert into task_items(id,user_id,title,completed_at) values (gen_random_uuid(),$1,'created done',now())",
  [a],
);
assert.equal((await collection(a)).count, 0);
for (const v of ["now()", "now()", "null", "now()"])
  await q("update task_items set completed_at=" + v + " where id=$1", [id]);
assert.equal((await collection(a)).count, 1);
const data = (await q("select * from task_items where id=$1", [id]))[0];
const rule = { kind: "daily", interval: 1, days: [], count: 4 };
await q("select days_task_write($1,1,'save',null,$2)", [
  id,
  { ...data, recurrence_rule: rule, completed_at: null },
]);
assert.equal((await collection(a)).count, 1);
const override = (day, rev, completed = true) =>
  q("select days_task_write($1,$2,'override',$3,$4)", [
    id,
    rev,
    day,
    {
      ...data,
      due_date: day,
      completed_at: completed ? new Date().toISOString() : null,
    },
  ]);
await override("2026-01-02", 2);
await assert.rejects(override("2026-01-02", 2));
await override("2026-01-02", 3, false);
await override("2026-01-02", 4);
await override("2026-01-08", 5);
assert.equal((await collection(a)).count, 2);
await q("delete from task_items where id=$1", [id]);
assert.equal((await collection(a)).count, 2);
for (let i = 3; i <= 51; i++) {
  const key = await add();
  await q("update task_items set completed_at=now() where id=$1", [key]);
  const { count, awards } = await collection(a);
  assert.equal(count, i);
  assert.deepEqual(
    awards.map((x) => x.id),
    ["phoenix", "draco", "ghosty"].slice(
      0,
      [10, 30, 50].filter((t) => i >= t).length,
    ),
  );
}
await q(
  "update profiles set character_id='ghosty',character_onboarding_completed=true where character_revision=1",
);
assert.equal(
  (await q("select character_revision from profiles"))[0].character_revision,
  2,
);
await q("select days_friend_seen($1,'phoenix')", [a]);
assert.equal((await collection(a)).awards[0].seen, true);
await login(b);
assert.equal((await collection(b)).count, 51);
assert.equal((await collection(b)).awards.length, 3);
assert.equal((await collection(b)).awards[0].seen, false);
assert.equal(
  (await q("select days_friend_seen($1,'phoenix') ok", [a]))[0].ok,
  false,
);
await db.exec("reset role");
for (const [anchor, kind, day, expected, options] of [
  ["2024-02-29", "yearly", "2025-02-28", true],
  ["2026-01-31", "monthly", "2026-02-28", true],
  ["2026-01-31", "monthly", "2026-03-28", false],
  ["2026-01-01", "weekly", "2026-01-08", false, { interval: 2 }],
  ["2026-01-01", "weekday", "2026-01-03", false],
  ["2026-01-01", "weekend", "2026-01-03", true],
  ["2026-01-01", "custom", "2026-01-04", true, { days: [0, 3], count: 1 }],
  ["2026-01-01", "custom", "2026-01-07", false, { days: [0, 3], count: 1 }],
  ["2026-01-01", "daily", "2026-01-07", false, { until: "2026-01-06" }],
]) {
  assert.equal(
    (
      await q("select days_private.friend_occurs($1,$2,$3) ok", [
        anchor,
        { kind, days: [], interval: 1, ...options },
        day,
      ])
    )[0].ok,
    expected,
  );
}
await migrate(migration);
await login(a);
assert.equal((await collection(a)).count, 51);
assert.equal((await collection(a)).awards[0].seen, true);
await db.exec("set app.sid='" + b + "'");
assert.equal(await collection(a), null);
await db.exec("reset role;delete from auth.users where id='" + a + "'");
for (const t of ["friend_unlocks", "friend_task_completions"])
  assert.deepEqual(
    await q("select * from " + t + " where user_id=$1", [a]),
    [],
  );
await db.close();
console.log(
  "PASS isolated PostgreSQL: migration twice, backfill, conversion, exceptions, thresholds, RLS, selection, revision, acknowledgement, cascade",
);
