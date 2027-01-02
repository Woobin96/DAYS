import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { documents, version, effective, deletionScope } from "../src/services/account/documents.ts";
import { mailto, supportEmail } from "../src/services/account/contact.ts";
import { sanitize, serialize } from "../src/services/account/export.ts";
import {
  defaults,
  parseSettings,
  formatClock,
} from "../src/services/account/settings.ts";
import { monthDays } from "../src/services/calendar/dates.ts";
import { removeAccount } from "../supabase/functions/delete-account/flow.ts";

test("설정 복원과 요일·시각 경계", () => {
  assert.deepEqual(parseSettings("broken"), defaults);
  assert.deepEqual(
    parseSettings('{"start":"unknown","days":0,"tasks":false}'),
    { ...defaults, tasks: false },
  );
  assert.equal(monthDays("2026-02-02")[0], "2026-02-01");
  assert.deepEqual(parseSettings('{"monday":true}'), defaults);
  assert.deepEqual(
    ["00:01", "12:30", "23:59"].map((v) => formatClock(v, true)),
    ["오전 12:01", "오후 12:30", "오후 11:59"],
  );
  assert.equal(formatClock("13:00", false), "13:00");
});
test("타인 자료와 비공개 경로·인증 정보 배제", () => {
  const row = {
    id: "test",
    user_id: "A",
    title: "메모",
    background_image_path: "private",
    refresh_token: "secret",
    subitems: [{ done: true, title: "ok", token: "secret" }],
  };
  assert.throws(() => sanitize("dday_items", [row], "B"));
  const archive = {
    dday_items: sanitize("dday_items", [row], "A"),
    task_items: sanitize("task_items", [row], "A"),
  };
  for (const kind of ["json", "csv"])
    assert.doesNotMatch(
      serialize(archive, kind),
      /private|secret|user_id|refresh_token/,
    );
  assert.equal(archive.dday_items[0].hasImage, true);
  assert.equal(archive.task_items[0].subitems[0].title, "ok");
});
test("CSV 수식·큰따옴표·줄바꿈 처리", () => {
  const csv = serialize(
    { events: [{ title: "  =2+2", description: 'a,"b"\nc' }] },
    "csv",
  );
  assert(csv.startsWith("\uFEFF"));
  assert(csv.includes("'  =2+2"));
  assert(csv.includes('"a,""b""\nc"'));
});
test("문서 버전과 고지·약관 구분", () => {
  const sql = readFileSync(
    "supabase/migrations/202701030001_my_documents.sql",
    "utf8",
  );
  assert(sql.includes(`('privacy','${version}','notice')`));
  assert(sql.includes(`('terms','${version}','required')`));
  assert(effective && !effective.includes("미정"));
  for (const doc of Object.values(documents)) {
    assert(!JSON.stringify(doc).match(/초안|확정 전|시행일 미정/));
    assert(doc.sections.every(([title, body]) => title && body));
  }
  assert.deepEqual(documents.privacy.sections.slice(-deletionScope.length), deletionScope);
  assert.deepEqual(documents["account-deletion"].sections.slice(-deletionScope.length), deletionScope);
  assert.match(JSON.stringify(documents.privacy), /Limited Use/);
  assert.match(JSON.stringify(deletionScope), /공동 루틴 기록은 서버에 남을 수 있습니다/);
});

test("문의·신고는 허용한 정보만 포함한 작성 링크를 만든다", () => {
  const device = { os: "Android 17", model: "A&B + #1", uid: "private", token: "private",
    email: "private@example.invalid", event: "private", location: "private" };
  for (const report of [false, true]) {
    const url = new URL(mailto("0.4.1", report ? device : undefined));
    assert.equal(url.protocol, "mailto:");
    assert.equal(url.pathname, "hmy1219@naver.com");
    assert.equal(url.pathname, supportEmail);
    assert.deepEqual([...url.searchParams.keys()], ["subject", "body"]);
    assert.equal(url.searchParams.get("subject"), report ? "[DAYS] 오류 신고" : "[DAYS] 서비스 문의");
    assert.deepEqual(url.searchParams.get("body").split("\r\n"), report
      ? ["앱 버전: 0.4.1", "OS 및 OS 버전: Android 17", "기기 모델: A&B + #1", "",
          "발생 화면:", "발생 현상:", "재현 절차:", "기대 결과:", "추가 참고 사항:"]
      : ["문의 유형:", "문의 내용:", "", "앱 버전: 0.4.1"]);
  }
});
const id = "00000000-0000-4000-8000-000000000001",
  path = id + "/" + id + "/" + id + ".jpg";
const request = {
  action: "delete",
  code: "123456",
  confirm: "회원 탈퇴",
  user_id: "someone-else",
};
function mock() {
  const log = [];
  const identity = { id, email: "test@example.invalid" };
  let keys = [path];
  const api = {
    current: async () => identity,
    send: async (email) => log.push(email),
    verify: async () => id,
    unlink: async () => {},
    files: async () => keys,
    remove: async (paths) => {
      log.push(paths[0]);
      keys = [];
    },
    destroy: async (owner) => log.push(owner),
  };
  return { api, log };
}
test("탈퇴 메일과 완료 요청 분리 및 본인만 삭제", async () => {
  const { api, log } = mock();
  assert.equal(await removeAccount({ action: "send" }, api), "sent");
  assert.deepEqual(log, ["test@example.invalid"]);
  assert.equal(await removeAccount(request, api), "deleted");
  assert.deepEqual(log, ["test@example.invalid", path, id]);
});
test("잘못된 확인 문구·인증·만료 세션·타인 경로 차단", async () => {
  const { api, log } = mock();
  await assert.rejects(removeAccount({ ...request, confirm: "" }, api));
  await assert.rejects(
    removeAccount(request, { ...api, verify: async () => "other" }),
  );
  await assert.rejects(
    removeAccount(request, { ...api, files: async () => ["other/" + path] }),
  );
  let calls = 0;
  await assert.rejects(
    removeAccount(request, {
      ...api,
      current: async () => {
        if (calls++) throw Error();
        return api.current();
      },
    }),
  );
  assert.deepEqual(log, []);
});
test("사진 정리와 최종 삭제 실패는 완료로 반환하지 않고 재시도", async () => {
  const { api, log } = mock();
  const fail = async () => {
    throw Error("failure");
  };
  await assert.rejects(removeAccount(request, { ...api, remove: fail }));
  assert.deepEqual(log, []);
  await assert.rejects(removeAccount(request, { ...api, destroy: fail }));
  assert.deepEqual(log, [path]);
  assert.equal(await removeAccount(request, api), "deleted");
  assert.deepEqual(log, [path, id]);
});
test("탈퇴 시 본인 재인증 후 Google 권한 철회에 실패하면 데이터 삭제를 중단한다", async () => {
  const { api, log } = mock();
  const unlink = async (owner) => {
    assert.equal(owner, id);
    log.push("revoke");
    throw Error("revoke");
  };
  await assert.rejects(
    removeAccount(request, { ...api, unlink, verify: async () => "other" }),
    /identity/,
  );
  assert.deepEqual(log, []);
  await assert.rejects(removeAccount(request, { ...api, unlink }), /revoke/);
  assert.deepEqual(log, ["revoke"]);
  await removeAccount(request, {
    ...api,
    unlink: async () => log.push("unlink"),
  });
  assert.deepEqual(log, ["revoke", "unlink", path, id]);
});
