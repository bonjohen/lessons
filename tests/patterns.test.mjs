// Run with: node --test tests/patterns.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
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
