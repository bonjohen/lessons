#!/usr/bin/env node
// Search the lessons from the command line.
//   node scripts/find-lesson.mjs "links 404 after moving the site"
// Options: --limit 5  --kind didnt-work  --area web  --json  --data more.jsonl (repeatable)
// A later --data file replaces entries that have the same id.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildIndex, find } from '../src/lib/findLessons.mjs';

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    limit: { type: 'string', default: '5' },
    kind: { type: 'string' },
    area: { type: 'string' },
    json: { type: 'boolean', default: false },
    data: { type: 'string', multiple: true, default: [] },
  },
});
const query = positionals.join(' ').trim();
const limit = Number(opt.limit);
if (!query || !Number.isInteger(limit) || limit < 1) {
  console.error('Usage: node scripts/find-lesson.mjs "<what is going wrong>" [--limit 5] [--kind K] [--area A] [--json] [--data FILE]');
  process.exit(2);
}
const byId = new Map();
for (const file of [fileURLToPath(new URL('../data/patterns.jsonl', import.meta.url)), ...opt.data]) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (line.trim()) { const l = JSON.parse(line); byId.set(l.id, l); }
  }
}
const lessons = [...byId.values()].filter((l) => (!opt.kind || l.kind === opt.kind) && (!opt.area || l.area === opt.area));
const hits = find(buildIndex(lessons), query, limit);
if (opt.json) console.log(JSON.stringify(hits.map((h) => h.lesson), null, 1));
else if (!hits.length) console.log(`No match among ${lessons.length} lessons. Try other words for the problem.`);
else for (const { lesson: l } of hits) {
  console.log(`${l.do}  [${l.id}, ${l.kind}]\n  When: ${l.when}\n  Why:  ${l.why}${l.enforced_by ? `\n  Check: ${l.enforced_by}` : ''}\n  ${l.evidence.map((e) => e.url).join('\n  ')}\n`);
}
