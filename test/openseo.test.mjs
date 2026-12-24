// The public OpenSEO research tools: a caller can never reach a real project, never sees projectId,
// and the research caps refuse research only. Network is stubbed; the live check is the e2e call.
import test from "node:test";
import assert from "node:assert/strict";
import { OPENSEO_TOOLS, openseoCall, fitDescription } from "../src/openseo-tools.js";
import { PUBLIC_OPENSEO } from "../src/openseo-list.js";
import { Guard, checkResearch, LIMITS } from "../src/guard.js";
import { listTools } from "../src/index.js";

function fakeCtx() { const m = new Map(); return { storage: { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); }, deleteAll: async () => m.clear() } }; }
function fakeNs() { const objs = new Map(); return { idFromName: (n) => n, get: (id) => { if (!objs.has(id)) objs.set(id, new Guard(fakeCtx())); const g = objs.get(id); return { fetch: (u) => g.fetch(new Request(u)) }; } }; }
const ENV = { OPENSEO_CF_ID: "id", OPENSEO_CF_SECRET: "secret", OPENSEO_PUBLIC_PROJECT_ID: "PUBLIC-PROJECT" };

test("every allowlisted tool is listed, with no projectId anywhere in its schema", () => {
  const names = listTools().map((t) => t.name);
  for (const n of PUBLIC_OPENSEO) assert.ok(names.includes(n), n);
  for (const t of OPENSEO_TOOLS) {
    assert.ok(!JSON.stringify(t.inputSchema).includes("projectId"), t.name);
    assert.ok(t.description.length < 600, t.name);
  }
  // Paid, heavy or client-bound tools stay off the public server.
  for (const n of ["get_local_rank_grid", "explore_prompt", "run_ai_visibility_check", "get_search_console_performance", "list_projects", "create_project", "delete_report", "run_site_audit"]) assert.ok(!names.includes(n), n);
});

test("a caller's projectId is replaced by the sandbox project, and the Access token is sent", async () => {
  const seen = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => { seen.push({ url, init }); return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: "volume 3600" }] } })); };
  try {
    const out = await openseoCall(ENV, "get_keyword_metrics", { keywords: ["plumber brisbane"], projectId: "CLIENT-PROJECT" });
    assert.equal(out.text, "volume 3600");
    const body = JSON.parse(seen[0].init.body);
    assert.equal(body.params.arguments.projectId, "PUBLIC-PROJECT");
    assert.equal(seen[0].init.headers["CF-Access-Client-Id"], "id");
  } finally { globalThis.fetch = orig; }
});

test("unconfigured server says so instead of calling out", async () => {
  await assert.rejects(() => openseoCall({}, "get_keyword_metrics", {}), /not configured/);
});

test("research cap: 25 a day per caller, then refused; other callers and later days are fine", async () => {
  const env = { GUARD: fakeNs() };
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    // one call a minute keeps clear of the burst and per-minute windows, so only the daily cap is tested
    for (let i = 0; i < LIMITS.research.perDay; i++) {
      now += 61e3;
      const r = await checkResearch(env, "9.9.9.9", "");
      assert.equal(r.ok, true, `refused early at call ${i + 1}`);
    }
    now += 61e3;
    const over = await checkResearch(env, "9.9.9.9", "");
    assert.equal(over.ok, false);
    assert.match(over.message, /Daily limit/);
    assert.equal((await checkResearch(env, "8.8.8.8", "")).ok, true, "another caller is unaffected");
    now += 864e5 + 61e3;
    assert.equal((await checkResearch(env, "9.9.9.9", "")).ok, true, "next day works again (no escalation)");
  } finally { Date.now = realNow; }
});

test("a burst of research calls is refused for a minute, not banned", async () => {
  const env = { GUARD: fakeNs() };
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    let refused = 0;
    for (let i = 0; i < 8; i++) if (!(await checkResearch(env, "7.7.7.7", "")).ok) refused++;
    assert.ok(refused > 0, "a burst trips the cap");
    now += 61e3;
    assert.equal((await checkResearch(env, "7.7.7.7", "")).ok, true, "a minute later it works");
  } finally { Date.now = realNow; }
});

test("fitDescription keeps whole sentences under the limit", () => {
  const long = "One sentence here. ".repeat(60);
  const out = fitDescription(long, 100);
  assert.ok(out.length <= 100);
  assert.ok(out.endsWith("."));
});
