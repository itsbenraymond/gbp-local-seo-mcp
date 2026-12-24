#!/usr/bin/env node
// Snapshots the input schemas of the OpenSEO tools the public MCP exposes (src/openseo-tools.js
// PUBLIC_OPENSEO) into src/openseo-schemas.json, with projectId removed: the Worker always
// injects the sandbox "Public MCP" project. Run on the VPS (it holds the Access service token):
//   node tools/sync-openseo-schemas.mjs /root/AI-OS/.env > src/openseo-schemas.json
import fs from 'node:fs';
import { PUBLIC_OPENSEO } from '../src/openseo-list.js';

const envFile = process.argv[2] || '/root/AI-OS/.env';
const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split('\n').map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]));
const r = await fetch('https://seo.kangaroogrowth.com.au/mcp', {
  method: 'POST',
  headers: {
    'content-type': 'application/json', accept: 'application/json, text/event-stream',
    'CF-Access-Client-Id': env.OPENSEO_ACCESS_CLIENT_ID, 'CF-Access-Client-Secret': env.OPENSEO_ACCESS_CLIENT_SECRET,
  },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
});
const raw = await r.text();
let j; try { j = JSON.parse(raw); } catch { j = JSON.parse(raw.split('\n').filter((l) => l.startsWith('data:')).pop().slice(5)); }
const out = {};
for (const name of PUBLIC_OPENSEO) {
  const t = j.result.tools.find((x) => x.name === name);
  if (!t) throw new Error(`OpenSEO has no tool ${name}`);
  const s = structuredClone(t.inputSchema);
  delete s.$schema;
  if (s.properties) delete s.properties.projectId;
  s.required = (s.required || []).filter((k) => k !== 'projectId');
  out[name] = { title: t.title || t.annotations?.title || name, description: t.description, inputSchema: s };
}
process.stdout.write(JSON.stringify(out, null, 1) + '\n');
