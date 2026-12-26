import test from "node:test";
import assert from "node:assert/strict";
import { ownerStatus, probeGemini } from "./status.ts";
test("guest status check does not call provider", async () => {
  let called = false;
  const result = await ownerStatus(false, async () => { called = true; return { private: true }; });
  assert.equal(result.status, 401); assert.equal(called, false);
  assert.deepEqual(result.body, { error: "Unauthorized" });
});
test("owner gets sanitized read-only status", async () => {
  assert.equal((await ownerStatus(true, async () => ({ healthy: true }))).status, 200);
  const fakeFetch: typeof fetch = async (input, init) => {
    assert.match(String(input), /models\?pageSize=1$/);
    assert.ok(init?.signal);
    return new Response("sensitive provider message", { status: 403 });
  };
  const failed = await probeGemini("test-key", fakeFetch);
  assert.equal(failed.health, "failed");
  assert.doesNotMatch(JSON.stringify(failed), /sensitive|test-key/);
  assert.equal((await probeGemini(undefined, fakeFetch)).health, "not_tested");
  assert.equal((await probeGemini("test-key", async () => new Response("{}"))).health, "confirmed");
});
