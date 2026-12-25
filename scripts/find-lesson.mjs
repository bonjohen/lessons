#!/usr/bin/env node
// Search the lessons from the command line.
//   node scripts/find-lesson.mjs "links 404 after moving the site"
// Options: --limit 5  --kind didnt-work  --area web  --json  --data more.jsonl (repeatable)
// A later --data file replaces entries that have the same id.
//   node scripts/find-lesson.mjs --set overnight-job
// A meta.jsonl beside a data file holds sets of lessons for one situation. The set that matches the
// query prints first, and the names of all sets print last so that the reader can choose one.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildIndex, find, findSet } from '../src/lib/findLessons.mjs';

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    limit: { type: 'string', default: '5' },
    kind: { type: 'string' },
    area: { type: 'string' },
    json: { type: 'boolean', default: false },
    set: { type: 'string' },
    data: { type: 'string', multiple: true, default: [] },
  },
});
const query = positionals.join(' ').trim();
const limit = Number(opt.limit);
if ((!query && !opt.set) || !Number.isInteger(limit) || limit < 1) {
  console.error('Usage: node scripts/find-lesson.mjs "<what is going wrong>" [--limit 5] [--kind K] [--area A] [--json] [--data FILE] | --set ID [--data FILE]');
  process.exit(2);
}
const read = (file) => fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
const byId = new Map();
const setsById = new Map();
for (const file of [fileURLToPath(new URL('../data/patterns.jsonl', import.meta.url)), ...opt.data]) {
  for (const l of read(file)) byId.set(l.id, l);
  const beside = path.join(path.dirname(file), 'meta.jsonl');
  if (fs.existsSync(beside)) for (const s of read(beside)) setsById.set(s.id, s);
}
const sets = [...setsById.values()];

function showSet(s) {
  console.log(`SET: ${s.name}  [${s.id}]\nUse when: ${s.when}`);
  if (s.example) console.log(`Example: ${s.example.text} ${s.example.url}`);
  const line = (x) => `${x.say ?? byId.get(x.id)?.do ?? x.id}  [${x.id}]\n   Without it: ${x.skip}`;
  s.lessons.forEach((x, i) => console.log(`${i + 1}. ${line(x)}`));
  if (s.also?.length) console.log('If you have time for more:');
  for (const x of s.also ?? []) console.log(`+  ${line(x)}`);
  if (s.gaps?.length) console.log('Not learned from a project yet, but worth guarding against:');
  for (const g of s.gaps ?? []) console.log(`- ${g.failure}. ${g.practice}`);
  console.log('');
}

if (opt.set) {
  const s = setsById.get(opt.set);
  if (!s) { console.error(`No set "${opt.set}". Sets: ${[...setsById.keys()].join(', ') || 'none found'}`); process.exit(1); }
  if (opt.json) console.log(JSON.stringify(s, null, 1)); else showSet(s);
  process.exit(0);
}
const lessons = [...byId.values()].filter((l) => (!opt.kind || l.kind === opt.kind) && (!opt.area || l.area === opt.area));
const hits = find(buildIndex(lessons), query, limit);
if (opt.json) console.log(JSON.stringify(hits.map((h) => h.lesson), null, 1));
else {
  const set = opt.kind || opt.area ? null : findSet(sets, query);
  if (set) showSet(set);
  if (!hits.length) console.log(`No match among ${lessons.length} lessons. Try other words for the problem.`);
  else for (const { lesson: l } of hits) {
  console.log(`${l.do}  [${l.id}, ${l.kind}]\n  When: ${l.when}\n  Why:  ${l.why}${l.enforced_by ? `\n  Check: ${l.enforced_by}` : ''}\n  ${l.evidence.map((e) => e.url).join('\n  ')}\n`);
}
  if (sets.length && !set) console.log(`Sets for a whole situation (open one with --set ID):\n${sets.map((x) => `  ${x.id}: ${x.when}`).join('\n')}`);
}
