import test from "node:test";
import assert from "node:assert/strict";
import {
  validate,
  callbackCode,
  singleExchange,
  message,
  invalidLink,
  network,
  setup,
  insecureWeb,
} from "../src/services/auth/policy.ts";
import { chunkStore } from "../src/storage/chunks.ts";
const input = {
  nickname: "데이즈",
  email: "test@example.invalid",
  password: "long-pass",
  confirm: "long-pass",
};
test("인증 입력 검증과 서버 정책", () => {
  assert.deepEqual(validate("signup", input), {});
  assert.ok(validate("login", { ...input, email: "bad" }).email);
  assert.ok(validate("signup", { ...input, nickname: " " }).nickname);
  assert.ok(validate("reset", { ...input, confirm: "wrong" }).confirm);
  assert.ok(validate("signup", { ...input, password: "1234567" }).password);
  assert.deepEqual(validate("login", { ...input, password: "old" }), {});
  assert.deepEqual(validate("forgot", { ...input, password: "" }), {});
});
test("원본 오류 숨김 및 네트워크, 취소, 링크 오류 구분", () => {
  assert.equal(message({ code: "config" }), setup);
  assert.equal(message({ code: "insecure_web" }), insecureWeb);
  assert.notEqual(setup, insecureWeb);
  assert.equal(message({ status: 503 }, true), network);
  assert.equal(message({ code: "otp_expired" }), invalidLink);
  assert.equal(message({ code: "cancelled" }), "로그인이 취소되었습니다.");
  assert.doesNotMatch(message(new Error("private")), /private/);
});
test("잘못된 인자와 중복 코드 차단", async () => {
  for (const p of [
    {},
    { code: ["a", "b"] },
    { code: "https://example.invalid" },
    { error: "access_denied", code: "12345678" },
  ])
    assert.throws(() => callbackCode(p));
  let count = 0;
  const exchange = singleExchange(async () => ++count);
  const code = callbackCode({ code: "valid-pkce-code" });
  assert.deepEqual(await Promise.all([exchange(code), exchange(code)]), [1, 1]);
  assert.equal(await exchange("second-code"), 2);
});
test("SecureStore 크기 제한, 실패 시 이전 세션 보존, 직렬화 및 삭제", async () => {
  const values = new Map();
  let fail = false;
  const store = chunkStore({
    getItem: async (k) => values.get(k) ?? null,
    setItem: async (k, v) => {
      assert.ok(Buffer.byteLength(v) < 2048);
      if (fail && k.endsWith(".1")) throw Error("storage");
      values.set(k, v);
    },
    removeItem: async (k) => {
      values.delete(k);
    },
  });
  const large = "한글🌿".repeat(5000);
  await store.setItem("auth", large);
  assert.equal(await store.getItem("auth"), large);
  fail = true;
  await assert.rejects(store.setItem("auth", large + "a"));
  assert.equal(await store.getItem("auth"), large);
  fail = false;
  await Promise.all([
    store.setItem("auth", large),
    store.setItem("auth", "last"),
  ]);
  assert.equal(await store.getItem("auth"), "last");
  await store.removeItem("auth");
  assert.equal(await store.getItem("auth"), null);
  assert.equal(values.size, 0);
});
