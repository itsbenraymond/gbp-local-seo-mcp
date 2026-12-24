// The free OpenSEO research tools (src/openseo-list.js), served on the public MCP by proxying to our
// OpenSEO Worker (seo.kangaroogrowth.com.au/mcp) with its Cloudflare Access service token.
// - Every call runs in the sandbox project OPENSEO_PUBLIC_PROJECT_ID; a caller's projectId is dropped,
//   so a stranger can never read or write a client project.
// - These hit our VPS scraper and the Keyword Planner quota, so they carry their own daily caps on top
//   of the normal guard: RESEARCH_LIMITS per caller and for everyone together (guard.js kinds
//   "research" and "researchGlobal").
import SCHEMAS from "./openseo-schemas.json" with { type: "json" };
import { PUBLIC_OPENSEO } from "./openseo-list.js";
import { checkResearch } from "./guard.js";

const OPENSEO_MCP = "https://seo.kangaroogrowth.com.au/mcp";

let rpcId = 0;
export async function openseoCall(env, name, args) {
  if (!env.OPENSEO_CF_ID || !env.OPENSEO_CF_SECRET || !env.OPENSEO_PUBLIC_PROJECT_ID) throw new Error("the research tools are not configured on this server yet");
  const { projectId, ...rest } = args || {};
  const r = await fetch(env.OPENSEO_MCP_URL || OPENSEO_MCP, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "CF-Access-Client-Id": env.OPENSEO_CF_ID,
      "CF-Access-Client-Secret": env.OPENSEO_CF_SECRET,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "tools/call", params: { name, arguments: { ...rest, projectId: env.OPENSEO_PUBLIC_PROJECT_ID } } }),
    signal: AbortSignal.timeout(55_000),
  });
  const raw = await r.text();
  let j = null;
  try { j = JSON.parse(raw); } catch {
    const line = raw.split("\n").filter((l) => l.startsWith("data:")).pop();
    try { j = line ? JSON.parse(line.slice(5)) : null; } catch { j = null; }
  }
  if (!j) throw new Error(`the research service answered ${r.status}`);
  if (j.error) throw new Error(j.error.message || "the research service refused the call");
  const text = (j.result?.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
  return { text: text || "No results.", error: !!j.result?.isError };
}

const RO_OPEN = (title) => ({ title, readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true });
const NOTE = " Live data, capped at a few dozen research calls a day per user.";
// Directory listings want descriptions under 600 characters: keep whole sentences that fit with NOTE.
export function fitDescription(d, max = 590 - NOTE.length) {
  const clean = String(d).replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]+(\s|$)/g) || [clean];
  let out = "";
  for (const s of sentences) { if ((out + s).trim().length > max) break; out += s; }
  return (out.trim() || clean.slice(0, max - 1).trim() + "…");
}

export const OPENSEO_TOOLS = PUBLIC_OPENSEO.map((name) => {
  const s = SCHEMAS[name];
  return {
    name,
    title: s.title,
    description: fitDescription(s.description) + NOTE,
    inputSchema: s.inputSchema,
    annotations: RO_OPEN(s.title),
    research: true,
    run: async (args, ctx = {}) => {
      const gate = await checkResearch(ctx.env, ctx.ip, ctx.sid);
      if (!gate.ok) return { text: gate.message, error: true };
      return openseoCall(ctx.env, name, args);
    },
  };
});
