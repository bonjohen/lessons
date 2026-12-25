// Run with: node --test tests/patterns.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { buildIndex, find } from '../src/lib/findLessons.mjs';

const lessons = fs.readFileSync('data/patterns.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const situations = JSON.parse(fs.readFileSync('tests/pattern-situations.json', 'utf8'));
// This repo is public. Evidence may only link to these public repos.
const PUBLIC_REPOS = new Set(['certification', 'portal', 'epicircles', 'lessons', 'data-readiness', 'gtm-medical', 'sdlc',
  'mdreader', 'Artemis', 'hax', 'soc2', 'ai_benchmark', 'jobclass', 'rpg', 'tasty', 'epstein', 'ai_usage', 'ai-coding',
  'story_v5', 'ai_swarm', 'cedar_terrace']);

test('every lesson has the same fields and a unique id', () => {
  assert.ok(lessons.length > 0);
  assert.equal(new Set(lessons.map((l) => l.id)).size, lessons.length);
  for (const l of lessons) {
    assert.deepEqual(Object.keys(l).sort(), ['area', 'date', 'do', 'enforced_by', 'evidence', 'id', 'kind', 'projects', 'when', 'why'], l.id);
    assert.ok(['pattern', 'idea', 'worked', 'didnt-work'].includes(l.kind), l.id);
    for (const f of ['area', 'do', 'when', 'why']) assert.ok(l[f].trim(), `${l.id} ${f}`);
    assert.match(l.id, /^[a-z0-9-]+$/);
    assert.match(l.date, /^\d{4}-\d\d-\d\d$/, l.id);
  }
});

test('evidence links only to public repos', () => {
  for (const l of lessons) {
    assert.ok(l.evidence.length, l.id);
    for (const e of l.evidence) {
      const repo = e.url.match(/^https:\/\/github\.com\/bonjohen\/([^/]+)\/(commit|blob)\//)?.[1];
      assert.ok(PUBLIC_REPOS.has(repo), `${l.id}: ${e.url}`);
    }
  }
});

test('links to files in this repo resolve', () => {
  for (const e of lessons.flatMap((l) => l.evidence)) {
    const p = e.url.match(/\/bonjohen\/lessons\/blob\/HEAD\/(.+)$/)?.[1];
    if (p) assert.ok(fs.existsSync(p), p);
  }
});

test('real situations find the right lesson in the top five', () => {
  const index = buildIndex(lessons);
  const missed = situations.filter(({ situation, expect }) => {
    const top = find(index, situation, 5).map((h) => h.lesson.id);
    return !expect.some((id) => top.includes(id));
  });
  assert.ok(situations.length > 0);
  assert.deepEqual(missed.map((m) => m.situation), []);
});

test('public sets use only public lessons and say what breaks without each one', () => {
  const ids = new Set(lessons.map((l) => l.id));
  const sets = fs.readFileSync('data/meta.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(sets.length > 0);
  for (const s of sets) {
    assert.ok(s.name && s.when && s.ask.length, s.id);
    assert.ok(s.lessons.length >= 8 && s.lessons.length <= 10, s.id);
    for (const x of [...s.lessons, ...(s.also ?? [])]) assert.ok(ids.has(x.id) && x.skip, `${s.id}: ${x.id}`);
    for (const g of s.gaps ?? []) assert.ok(g.failure && g.practice, s.id);
    if (s.example) assert.ok(s.example.text && s.example.label && [...PUBLIC_REPOS].some((r) => s.example.url.startsWith(`https://github.com/bonjohen/${r}/`)), s.id);
  }
});

test('sets beside a data file are matched, listed and opened by id', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sets-'));
  const [a, b] = lessons;
  const extra = path.join(dir, 'more.jsonl');
  fs.writeFileSync(extra, '');
  fs.writeFileSync(path.join(dir, 'meta.jsonl'), JSON.stringify({ id: 'night', name: 'A job that runs all night',
    when: 'You schedule a job', ask: ['build a nightly cron job'], lessons: [{ id: a.id, skip: 'X' }, { id: b.id, skip: 'Y' }],
    gaps: [{ failure: 'F', practice: 'P' }] }) + '\n');
  const run = (...args) => execFileSync(process.execPath, ['scripts/find-lesson.mjs', ...args], { encoding: 'utf8' });
  try {
    assert.match(run('build a nightly job', '--data', extra), /^SET: A job that runs all night/);
    const other = run('links 404 after moving the site', '--data', extra);
    assert.doesNotMatch(other, /^SET:/);
    assert.match(other, /night: You schedule a job\s*$/);
    assert.ok(run('--set', 'night', '--data', extra).includes(a.do));
    assert.throws(() => execFileSync(process.execPath, ['scripts/find-lesson.mjs', '--set', 'nope', '--data', extra], { stdio: 'pipe' }));
    assert.doesNotMatch(run('links 404 after moving the site'), /night: You schedule/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
