import { routineQA } from "./routine.mjs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = createRequire(
  resolve(process.argv[2] ?? ".", "package.json"),
)("@electric-sql/pglite");
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,not_after timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('app.sid'))$$;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant all on storage.objects to authenticated;
create schema cron;create table cron.job(jobname text,schedule text,active boolean);`);
for (const name of readdirSync("supabase/migrations")
  .filter((n) => n.endsWith(".sql"))
  .sort()) {
  try {
    const check = (file) =>
      db.exec(readFileSync("docs/together/" + file + ".sql", "utf8"));
    if (name.endsWith("_together.sql")) {
      const before = await check("before");
      assert.equal(before[1].rows.length, 0);
    }
    const verify = (file) =>
      db.exec(readFileSync("docs/routine/" + file + ".sql", "utf8"));
    if (name.endsWith("_routine.sql")) {
      const before = await verify("before");
      assert(Object.values(before[0].rows[0]).every(Boolean));
      assert.equal(before[1].rows.length, 0);
      assert.equal(
        readFileSync("docs/routine/migration.sql", "utf8"),
        readFileSync("supabase/migrations/" + name, "utf8"),
      );
    }
    await db.exec(readFileSync("supabase/migrations/" + name, "utf8"));
    if (name.endsWith("_routine.sql")) {
      const after = await verify("after");
      assert.equal(after[0].rows.length, 3);
      assert(Object.values(after[1].rows[0]).every(Boolean));
      const rls = await verify("rls");
      assert.equal(rls[0].rows.length, 0);
      assert.deepEqual(
        rls[1].rows.filter((x) => x.server_rpc).map((x) => x.name),
        ["service_role"],
      );
      assert.deepEqual(
        rls[1].rows.filter((x) => x.app_rpc).map((x) => x.name),
        ["authenticated"],
      );
    }
    if (name.endsWith("_together.sql")) {
      const after = await check("after");
      assert.equal(after[0].rows.length, 8);
      assert(after[0].rows.every((t) => t.relrowsecurity));
      const rls = await check("rls");
      assert.equal(rls[0].rows.length, 0);
      assert.deepEqual(
        rls[1].rows.filter((x) => x.server_rpc).map((x) => x.role_name),
        ["service_role"],
      );
      assert.deepEqual(rls[2].rows[0], {
        own_signal: true,
        write_signal: false,
        anonymous_signal: false,
      });
    }
  } catch (e) {
    console.error(name, e.message, e.position, e.where);
    process.exit(1);
  }
}
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const [a, b, c] = [1, 2, 3].map(
  (i) => "00000000-0000-4000-8000-00000000000" + i,
);
for (const id of [a, b, c])
  await db.exec(
    "insert into auth.users values ('" +
      id +
      "','{}');insert into auth.sessions values ('" +
      id +
      "','" +
      id +
      "',null)",
  );
let u, couple;
async function as(id) {
  u = id;
  await db.exec(
    "set role authenticated;set app.uid='" + id + "';set app.sid='" + id + "'",
  );
}
async function rpc(action, p = {}) {
  return (
    await q("select days_together($1,$2) result", [
      action,
      { account: u, couple, ...p },
    ])
  )[0].result;
}
try {
  await db.exec("set role anon");
  await assert.rejects(rpc("read"));
  await db.exec("reset role");
  await q(
    "insert into notification_preferences(user_id,enabled) values ($1,true),($2,true)",
    [a, b],
  );
  const notices = async (id) => {
    await db.exec("reset role");
    const v = (await q("select days_together_sources($1) n", [id]))[0].n;
    await as(u);
    return v;
  };
  await as(a);
  const expired = await rpc("issue");
  await db.exec(
    "reset role; update days_private.invites set expires=now()-interval '1 hour' where sender='" +
      a +
      "'",
  );
  await as(b);
  assert.equal((await rpc("review", { code: expired })).error, "invalid");
  await as(a);
  const revoked = await rpc("issue");
  await rpc("revoke");
  await as(b);
  assert.equal((await rpc("review", { code: revoked })).error, "invalid");
  await as(a);
  const stale = await rpc("issue"),
    code = await rpc("issue");
  assert.equal((await rpc("review", { code })).error, "invalid");
  await as(b);
  await assert.rejects(rpc("accept", { code }));
  assert.equal((await rpc("review", { code: stale })).error, "invalid");
  await rpc("review", { code });
  await as(c);
  await rpc("review", { code });
  await as(b);
  await rpc("accept", { code });
  const pair = await rpc("read");
  couple = pair.id;
  const afterSplit = await routineQA({ db, q, as, a, b, c, pair_id: couple });
  assert.equal(pair.people.length, 2);
  assert((await notices(a)).some((r) => r.item.instant));
  assert(!(await notices(b)).some((r) => r.item.instant));
  await assert.rejects(q("select days_together_sources($1)", [a]));
  await as(c);
  await assert.rejects(rpc("accept", { code }));
  assert.equal(await rpc("read"), null);
  await assert.rejects(rpc("read", { account: b }));
  await assert.rejects(rpc("save", { kind: "todo", title: "intruder" }));
  await assert.rejects(q("select * from days_private.members"));
  assert.equal((await q("select * from together_signal")).length, 0);
  await as(a);
  await assert.rejects(rpc("issue"));
  await assert.rejects(rpc("save", { kind: "todo", title: "x", assignee: c }));
  await rpc("save", { kind: "todo", title: "x", assignee: b });
  const item = (await rpc("read")).entries[0];
  await as(b);
  await rpc("toggle", item);
  await assert.rejects(rpc("toggle", item));
  const val = {
    title: "date",
    all_day: true,
    start_date: "2027-01-01",
    end_date: "2027-01-03",
    timezone: "Asia/Seoul",
    recurrence_rule: "FREQ=DAILY;INTERVAL=1;UNTIL=20271231",
  };
  const change = {
    id: crypto.randomUUID(),
    scope: "all",
    value: val,
    revision: 0,
    day: "2027-01-01",
  };
  await rpc("event", change);
  assert((await notices(a)).some((r) => r.item.title === "date"));
  await as(a);
  const event = (await rpc("read")).events[0];
  assert.equal(event.user_id, b);
  const edit = { ...change, id: event.id, revision: 1 };
  await assert.rejects(rpc("event", { ...edit, transfer: "private" }));
  await rpc("event", { ...edit, value: { ...val, title: "updated" } });
  await as(b);
  await assert.rejects(rpc("event", edit));
  assert.equal((await rpc("read")).events[0].title, "updated");
  await rpc("event", { ...edit, revision: 2, transfer: "private" });
  assert.equal((await rpc("read")).events.length, 0);
  assert.equal((await q("select * from events")).length, 1);
  await as(a);
  assert.equal((await q("select * from events")).length, 0);
  await as(b);
  const personal = (await q("select id,revision from events"))[0];
  await rpc("event", { ...change, ...personal, transfer: "share" });
  assert.equal((await q("select * from events")).length, 0);
  await as(a);
  const master = (await rpc("read")).events[0];
  await rpc("event", { ...edit, id: master.id, scope: "one", value: null });
  await as(b);
  const updated = (await rpc("read")).events[0];
  assert.equal(updated.exceptions[0].cancelled, true);
  await rpc("event", {
    ...edit,
    id: master.id,
    revision: updated.revision,
    value: null,
  });
  await as(a);
  assert.equal((await rpc("read")).events.length, 0);
  await rpc("preferences", { enabled: false });
  assert.equal((await notices(a)).length, 0);
  await rpc("preferences", { enabled: true });
  await rpc("profile", {
    nickname: "우리",
    revision: 1,
    since: "2024-02-29",
    show_dates: true,
  });
  await rpc("save", {
    kind: "anniversary",
    title: "기념일",
    day: "2027-01-01",
  });
  await as(b);
  assert.equal((await rpc("read")).show_dates, true);
  await as(a);
  const photo = couple + "/" + u + "/" + crypto.randomUUID() + ".jpg";
  await q("insert into storage.objects values ('days-diary',$1)", [photo]);
  await rpc("save", {
    kind: "diary",
    day: "2027-01-02",
    title: "record",
    photo,
  });
  await as(c);
  assert.equal((await q("select * from storage.objects")).length, 0);
  await as(b);
  assert.equal((await q("select * from storage.objects")).length, 1);
  const diary = (await rpc("read")).entries.find((e) => e.kind === "diary");
  await assert.rejects(rpc("delete", diary));
  await assert.rejects(rpc("preferences", { couple: c, enabled: false }));
  assert.deepEqual(
    (await q("select user_id from together_signal")).map((x) => x.user_id),
    [b],
  );
  await db.exec("reset role");
  await q(
    "insert into notification_history(user_id,kind,source,calendar_id,day,title,detail,scheduled_at) values ($1,'calendar','shared',$2,current_date,'fixture','fixture',now()),($1,'calendar','private','',current_date,'fixture','fixture',now())",
    [a, "our:" + couple],
  );
  await as(a);
  assert.equal((await q("select source from notification_history")).length, 2);
  await as(b);
  assert.equal((await q("select source from notification_history")).length, 0);
  await rpc("disconnect");
  await afterSplit();
  assert.equal((await notices(a)).length, 0);
  await as(a);
  assert.deepEqual(await q("select source from notification_history"), [
    { source: "private" },
  ]);
  assert.equal(await rpc("read"), null);
  assert.equal((await q("select * from storage.objects")).length, 0);
  await assert.rejects(rpc("event", change));
  await as(c);
  for (let i = 0; i < 11; i++) await rpc("review", { code: "invalid" });
  assert.equal((await rpc("review", { code: "invalid" })).error, "limit");
  const invite = await rpc("issue");
  await as(a);
  await rpc("review", { code: invite });
  await rpc("accept", { code: invite });
  const next = await rpc("read");
  assert.notEqual(next.id, couple);
  assert.equal(next.entries.length, 0);
  await assert.rejects(rpc("event", change));
  assert.equal((await q("select * from storage.objects")).length, 0);
  await db.exec("set app.sid='" + b + "'");
  await assert.rejects(rpc("read"));
  await as(b);
  assert.equal(await rpc("read"), null);
  console.log(
    "PASS A/B/C invite, isolation, revision, transfer, photos, disconnect",
  );
} catch (e) {
  console.error(e.message, e.where, e.stack?.slice(0, 800));
  process.exitCode = 1;
}
await db.close();
