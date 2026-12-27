// Optional Windows integration test: only connect to a fresh, loopback-only instance.
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const root = resolve(process.argv[2] ?? ".");
const { Client } = createRequire(join(root, "package.json"))("pg");
const bin = join(
  root,
  "node_modules/@embedded-postgres/windows-x64/native/bin",
);
const dir = mkdtempSync(join(tmpdir(), "days-test-"));
const password = randomBytes(24).toString("hex");
const port = 52000 + Math.floor(Math.random() * 10000);
function run(exe, args, input) {
  execFileSync(join(bin, exe + ".exe"), args, {
    windowsHide: true,
    stdio: "ignore",
    input,
    encoding: "utf8",
    timeout: 45000,
  });
}
const ctl = (...args) => run("pg_ctl", ["-D", dir, "-w", ...args]);
const clients = [];
async function connect() {
  const c = new Client({
    user: "postgres",
    database: "postgres",
    host: "127.0.0.1",
    password,
    port,
  });
  await c.connect();
  clients.push(c);
  return c;
}
const pwfile = dir + ".pw";
writeFileSync(pwfile, password + "\n", { flag: "wx", mode: 0o600 });
try {
  run("initdb", [
    "-D",
    dir,
    "--no-sync",
    "-U",
    "postgres",
    "-E",
    "UTF8",
    "--locale=C",
    "--auth=scram-sha-256",
    "--pwfile=" + pwfile,
  ]);
} finally {
  unlinkSync(pwfile);
}
ctl("-l", join(dir, "run.log"), "-o", "-h 127.0.0.1 -p " + port, "start");
try {
  const admin = await connect();
  await admin.query(`create role anon; create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('app.uid'))$$;`);
  for (const f of [
    "202612150001_profiles",
    "202612160002_tasks",
    "202612230001_days_friends",
    "202612240001_secret_friends",
    "202612270001_friend_attendance",
  ])
    await admin.query(
      readFileSync(
        new URL("../../supabase/migrations/" + f + ".sql", import.meta.url),
        "utf8",
      ),
    );
  const id = randomUUID();
  await admin.query(
    `insert into auth.users values ('${id}',null);insert into auth.sessions values ('${id}','${id}',null)`,
  );
  const tasks = (
    await admin.query(
      "insert into task_items(user_id,id,title) select $1,gen_random_uuid(),'sample' from generate_series(1,51) returning id",
      [id],
    )
  ).rows;
  const workers = await Promise.all(
    Array.from({ length: 6 }, async () => {
      const c = await connect();
      await c.query(
        `set role authenticated;set app.uid='${id}';set statement_timeout='12s'`,
      );
      return c;
    }),
  );
  const starts = await Promise.allSettled(
    workers.map((c, i) =>
      c.query("select days_friend_attend($1,$2)", [
        id,
        ["momo", "dubu", "pipi", "foxy", "bit", "bini"][i],
      ]),
    ),
  );
  assert.equal(starts.filter((r) => r.status === "fulfilled").length, 1);
  await admin.query(
    "insert into friend_attendance(user_id,attendance_date) select $1,(now() at time zone 'Asia/Seoul')::date-i from generate_series(1,13)i",
    [id],
  );
  const entries = await Promise.all(
    workers.map(async (c, i) => {
      await c.query(
        i % 2
          ? "set time zone 'America/New_York'"
          : "set time zone 'Asia/Seoul'",
      );
      return (await c.query("select days_friend_attend($1) record", [id]))
        .rows[0].record;
    }),
  );
  for (const value of entries) {
    assert.equal(value.days, 14);
    assert.equal(value.basic.length, 3);
    assert.deepEqual(value.basic, entries[0].basic);
  }
  console.log(
    "PASS six concurrent selections and identical attendance rewards",
  );
  const done = (i, w) =>
    workers[w].query("update task_items set completed_at=now() where id=$1", [
      tasks[i].id,
    ]);
  const status = async () =>
    (await workers[0].query("select days_friend_collection($1) c", [id]))
      .rows[0].c;
  await Promise.all(workers.map((_, i) => done(0, i)));
  assert.equal((await status()).count, 1);
  for (const n of [9, 10, 11, 29, 30, 31, 49, 50, 51]) {
    const before = (await status()).count;
    await Promise.all(
      workers.map(async (_, w) => {
        for (let i = before + w; i < n; i += workers.length) await done(i, w);
      }),
    );
    const s = await status();
    assert.equal(s.count, n);
    assert.equal(s.awards.length, [10, 30, 50].filter((t) => n >= t).length);
  }
  console.log(
    "PASS PostgreSQL 16, six independent connections, same task and concurrent distinct task credits",
  );
} finally {
  await Promise.allSettled(clients.map((c) => c.end()));
  ctl("-m", "fast", "stop");
}
