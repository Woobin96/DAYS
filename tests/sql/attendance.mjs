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

await migrate("202612240001_secret_friends");
await db.exec("update profiles set character_id='ghosty' where id='" + b + "'");
const operatorSql = (name) =>
  readFileSync(
    new URL("../../docs/attendance/" + name + ".sql", import.meta.url),
    "utf8",
  ).replace("YOUR_DEVELOPER_UID", a);
await db.exec(operatorSql("before"));
for (let i = 0; i < 2; i++) await migrate("202612270001_friend_attendance");
const checks = await db.exec(operatorSql("after"));
assert.equal(Number(checks[0].rows[0].missing_ownership), 0);
assert.equal(checks[3].rows[0].anonymous, false);
assert.ok(checks[4].rows.every((r) => r.relrowsecurity && !r.writable));
const login = (id) =>
  db.exec(
    "set role authenticated;set app.uid='" + id + "';set app.sid='" + id + "'",
  );
const check = async (id, first = null) =>
  (await q("select days_friend_attend($1,$2) v", [id, first]))[0].v;
await login(a);
assert.equal((await check(a)).basic[0].source, "LEGACY");
assert.equal((await check(a)).days, 1);
await assert.rejects(check(b));
await assert.rejects(check(a, "bit"));
await assert.rejects(
  q("update profiles set character_id='bit' where id=$1", [a]),
);
for (const table of [
  "friend_attendance",
  "friend_basic_unlocks",
  "friend_admin_entitlements",
]) {
  await assert.rejects(
    q("insert into " + table + "(user_id) values ($1)", [a]),
  );
  await assert.rejects(q("delete from " + table));
}
await login(b);
assert.equal((await q("select * from friend_attendance")).length, 0);
assert.equal((await check(b)).basic.length, 0);
await db.exec("reset role");
await q(
  "insert into friend_attendance(user_id,attendance_date) select $1,(now() at time zone 'Asia/Seoul')::date-i from generate_series(1,13)i",
  [b],
);
await login(b);
assert.equal((await check(b)).basic.length, 0);
const late = await check(b, "bit");
assert.equal(late.count, 51);
assert.equal(late.awards.length, 3);
assert.equal(late.basic.length, 3);
assert.deepEqual((await check(b, "bit")).basic, late.basic);
await assert.rejects(check(b, "momo"));
await db.exec("reset role");
await db.exec(operatorSql("grant"));
await login(a);
assert.equal((await check(a)).admin, true);
await q("update profiles set character_id='ghosty' where id=$1", [a]);
await db.exec("reset role");
await db.exec(operatorSql("revoke"));
assert.equal(
  (await q("select character_id from profiles where id=$1", [a]))[0]
    .character_id,
  "momo",
);
for (const n of [1, 6, 7, 8, 13, 14, 15, 21, 28, 35, 42, 49, 55, 56, 57, 100]) {
  await q(
    "insert into friend_attendance(user_id,attendance_date) select $1,(now() at time zone 'Asia/Seoul')::date-i from generate_series(1,$2::int-1)i on conflict do nothing",
    [a, n],
  );
  await login(a);
  const state = await check(a);
  assert.equal(state.days, n);
  assert.equal(
    new Set(state.basic.map((t) => t.id)).size,
    Math.min(9, 1 + Math.floor(n / 7)),
  );
  await db.exec("reset role");
}
console.log(
  "PASS legacy, isolation, entitlement revoke, delayed selection, retries, milestones through 100",
);

// Only in the disposable DB: sample the first random draw for 800 starters.
await db.exec(`create temporary table samples as select gen_random_uuid() id from generate_series(1,800);
insert into auth.users select id,null from samples;
insert into friend_basic_unlocks(user_id,character_id,unlock_source,announcement_seen_at)
select id,'momo','INITIAL',now() from samples;
insert into friend_attendance(user_id,attendance_date) select id,current_date-i from samples,generate_series(1,7)i;
select days_private.friend_settle(id) from samples;`);
const distribution = await q(
  "select character_id,count(*)::int n from friend_basic_unlocks join samples on id=user_id where attendance_milestone=7 group by character_id",
);
assert.equal(distribution.length, 8);
assert.equal(
  distribution.reduce((n, row) => n + row.n, 0),
  800,
);
console.log("800 draws", distribution);
await db.exec("set role anon");
await assert.rejects(check(a));
await login(a);
await db.exec("set app.sid='00000000-0000-4000-8000-000000000077'");
await assert.rejects(check(a));
await db.exec("reset role");
await q("delete from auth.users where id=$1", [a]);
assert.equal(
  (await q("select * from friend_basic_unlocks where user_id=$1", [a])).length,
  0,
);
// Substitute a clock only inside this ephemeral database.
const schema = readFileSync(
  new URL(
    "../../supabase/migrations/202612270001_friend_attendance.sql",
    import.meta.url,
  ),
  "utf8",
);
await db.exec(
  schema.replaceAll(
    "statement_timestamp()",
    "current_setting('test.clock')::timestamptz",
  ),
);
const c = "00000000-0000-4000-8000-000000000003";
await db.exec(
  "insert into auth.users values ('" +
    c +
    "',null);insert into auth.sessions values ('" +
    c +
    "','" +
    c +
    "',null)",
);
await login(c);
await db.exec(
  "set time zone 'America/New_York';set test.clock='2026-03-08 14:59:59+00'",
);
assert.equal((await check(c)).refreshMs, 1000);
await db.exec("set time zone 'Pacific/Auckland'");
assert.equal((await check(c)).days, 1);
await db.exec("set test.clock='2026-03-08 15:00:00+00'");
assert.equal((await check(c)).days, 2);
console.log("PASS Seoul midnight, timezone independence, SQL Editor scripts");
await db.close();
