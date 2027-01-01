import { createRequire } from "node:module";
import { resolve } from "node:path";
const { PGlite } = createRequire(
  resolve(process.argv[2] ?? ".", "package.json"),
)("@electric-sql/pglite");
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const a = "00000000-0000-4000-8000-000000000001";
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,not_after timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('app.sid'))$$;`);
for (const f of ["202612150001_profiles", "202612150002_calendar"])
  await db.exec(readFileSync("supabase/migrations/" + f + ".sql", "utf8"));
const q = async (sql, args = []) => (await db.query(sql, args)).rows;

await db.exec(
  "create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant all on storage.objects to authenticated",
);
await db.exec(
  readFileSync("supabase/migrations/202612160001_dday.sql", "utf8"),
);

const verify = readFileSync("docs/TASK_DATA_MODEL.md", "utf8")
  .split("```sql")[1]
  .split("```")[0];
assert.equal(
  (await db.query(verify)).rows.filter(
    (r) =>
      r.base_ready &&
      !r.present &&
      !r.signup_trigger &&
      r.functions_found === 0,
  ).length,
  3,
);
await db.exec(
  readFileSync("supabase/migrations/202612160002_tasks.sql", "utf8"),
);

assert.equal(
  (await db.query(verify)).rows.filter(
    (r) =>
      r.base_ready &&
      r.present &&
      r.rls &&
      r.policies === 4 &&
      r.anon_access === false &&
      r.signup_trigger &&
      r.functions_found === 6,
  ).length,
  3,
);
console.log("verification SQL passed before and after");
const b = a.replace(/1$/, "2");
for (const id of [a, b])
  await db.exec(
    "insert into auth.users values ('" +
      id +
      "','{}');insert into auth.sessions values ('" +
      id +
      "','" +
      id +
      "',null)",
  );
const as = (id) =>
  db.exec(
    "set role authenticated;set app.uid='" + id + "';set app.sid='" + id + "'",
  );

await db.exec("create role service_role bypassrls;");
await db.exec(
  readFileSync("supabase/migrations/202612160003_my_privacy.sql", "utf8"),
);
await db.exec(
  readFileSync("supabase/migrations/202612160004_google_calendar.sql", "utf8"),
);
await db.exec(
  readFileSync("supabase/migrations/202612170001_notifications.sql", "utf8"),
);
await db.exec(
  readFileSync("supabase/migrations/202612180001_dday_google.sql", "utf8"),
);
await db.exec(
  readFileSync("supabase/migrations/202612190001_notice_options.sql", "utf8"),
);
await db.exec(
  readFileSync(
    "supabase/migrations/202612200001_notification_defaults.sql",
    "utf8",
  ),
);
await q(
  "insert into notification_preferences(user_id,enabled,timed_minutes) values ($1,false,30)",
  [b],
);
await db.exec(
  "create schema cron; create table cron.job(jobname text,schedule text,active boolean)",
);
await db.exec(readFileSync("docs/notification-v2/before.sql", "utf8"));
const migration = readFileSync(
  "supabase/migrations/202612280001_notification_v2.sql",
  "utf8",
);
await db.exec(migration);
await db.exec(migration);
const token = "ExpoPushToken[fixture_test_only]";
const route = (owner, t) => q("select days_notice_route($1,$2) ok", [owner, t]);
await as(a);
await assert.rejects(route(b, token));
await assert.rejects(route(a, "bad"));
await route(a, token);
const settings = async () =>
  (await q("select * from notification_preferences"))[0];
assert.equal((await settings()).enabled, true);
await db.exec("reset role");
const devices = () =>
  q("select id,user_id,registered_at from days_notice_targets()");
const original = await devices();
assert.equal(original.length, 1);
await as(a);
await route(a, token);
await db.exec("reset role");
assert.deepEqual(await devices(), original);
await q(
  "insert into events(id,user_id,calendar_id,title,timezone,all_day,start_at,end_at) select $1,$1,id,'회의','Asia/Seoul',false,now()+interval '1 hour',now()+interval '2 hours' from calendars where user_id=$1 and source_type='personal'",
  [a],
);
await as(a);
const read = async () =>
  (await q("select days_notice_sources($1) as items", [a]))[0].items;
assert.deepEqual((await read())[0].offsets, [10]);
await q(
  "update notification_preferences set timed_minutes=15 where user_id=$1",
  [a],
);
assert.deepEqual((await read())[0].offsets, [15]);
await q(
  "insert into notification_rules(user_id,kind,source,offsets) values ($1,'calendar',$2,'{}')",
  [a, a],
);
assert.deepEqual((await read())[0].offsets, []);
await as(b);
await route(b, token);
assert.equal((await settings()).enabled, false);
assert.equal((await settings()).timed_minutes, 30);
await db.exec("reset role");
assert.equal((await devices())[0].user_id, b);
await as(b);
await route(b, null);
await db.exec("reset role");
assert.equal((await devices()).length, 0);
const history = () =>
  q(
    "insert into notification_history(user_id,kind,source,calendar_id,day,title,detail,scheduled_at,occurrence_key) values($1,'calendar','fixture','',current_date,'test','test',clock_timestamp(),'single')",
    [a],
  );
await history();
await assert.rejects(history(), (e) => e.code === "23505");
console.log(
  "PASS ownership, registration, opt-out, lead times, token transfer, revocation and occurrence uniqueness",
);
const other = "00000000-0000-4000-8000-000000000099";
await q("insert into auth.sessions values($1,$2,null)", [other, a]);
await as(a);
await route(a, token);
await db.exec("set app.sid='" + other + "'");
await route(a, "ExpoPushToken[fixture_second]");
await route(a, "ExpoPushToken[fixture_rotated]");
await db.exec("reset role");
assert.equal((await devices()).length, 2);
const after = await db.exec(
  readFileSync("docs/notification-v2/after.sql", "utf8"),
);
assert.deepEqual(after[1].rows[0], { signed_in: true, anonymous: false });
assert.equal(Number(after.at(-1).rows[0].duplicate_routes), 0);
console.log("PASS preflight, postflight, multiple sessions and rotation");
await db.exec(
  readFileSync("supabase/migrations/202701010001_friends_push.sql", "utf8"),
);
await as(a);
const before = await settings();
assert.equal(before.show_friend, true);
await q(
  "insert into notification_preferences(user_id,show_friend) values ($1,false) on conflict(user_id) do update set show_friend = excluded.show_friend",
  [a],
);
const updated = await settings();
assert.deepEqual(updated, { ...before, show_friend: false });
assert.equal(
  (
    await q(
      "update notification_preferences set show_friend=false where user_id=$1 returning user_id",
      [b],
    )
  ).length,
  0,
);
await as(b);
assert.equal((await settings()).show_friend, true);
assert.equal((await settings()).enabled, false);
await db.exec("reset role");
await q(
  "update auth.sessions set not_after=now()-interval '1 minute' where id=$1",
  [a],
);
await as(a);
assert.equal(await settings(), undefined);
console.log(
  "PASS FRIENDS default, preference-only cutoff, owner isolation and expired session",
);
await db.close();
