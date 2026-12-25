// The one search used by the site, the command line and the tests.
// BM25 over weighted fields, with light stemming and a small synonym list.

const FIELDS = { do: 3, when: 3, why: 1.5, id: 1.5, area: 1, projects: 0.5, enforced_by: 0.5 };
const STOP = new Set(
  ('a an and are as at be been but by can do does for from get got had has have how i if in into is it its just ' +
   'me my no not of on or our so some that the their them then there they this to was we what when which who will with you your').split(' '),
);
// Each group is one idea: a word in the query also matches the rest of its group at a lower weight.
const GROUPS = [
  'ci build-server pipeline-build actions', 'llm model gpt claude ai', 'js javascript', 'db database',
  'locked lock', '404 broken missing', 'crash fail break', 'retry rerun redo', 'duplicate twice double',
  'slow forever performance', 'mobile phone', 'json format schema', 'csv file', 'secret credential token key password',
  'citation quote cite', 'rag retrieval', 'subagent agent', 'deprecated old retired', 'empty nothing zero none',
  'laptop machine locally workstation', 'column schema', 'kill stop', 'charge bill cost', 'picture image photo',
  'header sticky fixed', 'context session handover', 'deploy publish release', 'injection untrusted',
  'elasticsearch search', 'sideways scroll', 'name person people', 'conflict merge', 'update change',
].map((g) => g.split(' '));

export function stem(w) {
  if (w.length > 4) w = w.replace(/(ies)$/, 'y').replace(/(sses)$/, 'ss').replace(/([^s])s$/, '$1');
  if (w.length > 5) w = w.replace(/(ing|ed)$/, '');
  if (w.length > 3) w = w.replace(/(.)\1$/, '$1').replace(/e$/, '');
  return w;
}
export function words(text) {
  return (String(text ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !STOP.has(w)).map(stem);
}
const SYN = new Map();
for (const g of GROUPS) {
  const s = [...new Set(g.flatMap(words))];
  for (const w of s) SYN.set(w, [...new Set([...(SYN.get(w) ?? []), ...s.filter((x) => x !== w)])]);
}

export function buildIndex(lessons) {
  const docs = lessons.map((lesson) => {
    const tf = new Map();
    let len = 0;
    for (const [field, weight] of Object.entries(FIELDS)) {
      const value = Array.isArray(lesson[field]) ? lesson[field].join(' ') : lesson[field];
      for (const w of words(value)) { tf.set(w, (tf.get(w) ?? 0) + weight); len += weight; }
    }
    return { lesson, tf, len };
  });
  const df = new Map();
  for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const avg = docs.reduce((n, d) => n + d.len, 0) / (docs.length || 1);
  return { docs, df, avg };
}

export function find(index, query, limit = 10) {
  const terms = new Map();
  for (const w of words(query)) {
    terms.set(w, 1);
    for (const s of SYN.get(w) ?? []) if (!terms.has(s)) terms.set(s, 0.35);
  }
  const N = index.docs.length;
  const hits = [];
  for (const d of index.docs) {
    let score = 0;
    for (const [w, weight] of terms) {
      const tf = d.tf.get(w);
      if (!tf) continue;
      const df = index.df.get(w);
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      score += weight * idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * d.len / index.avg));
    }
    if (score > 0) hits.push({ lesson: d.lesson, score });
  }
  return hits.sort((a, b) => b.score - a.score || a.lesson.id.localeCompare(b.lesson.id)).slice(0, limit);
}

// Meta lessons: sets of lessons for one situation. A set matches when the query describes the
// situation (name, `when` and the sample requests in `ask`), not when it names one problem inside it.
// A word used by several sets counts for less. Returns the best set or null.
export function findSet(sets, query) {
  const asked = [...new Set(words(query))];
  const texts = sets.map((s) => new Set([s.name, s.when, ...(s.ask ?? [])].flatMap(words)));
  let best = null;
  texts.forEach((text, i) => {
    const shared = asked.filter((w) => text.has(w));
    const score = shared.reduce((n, w) => n + 1 / texts.filter((t) => t.has(w)).length, 0);
    if (shared.length >= 2 && shared.length / asked.length >= 0.4 && score >= 1 && (!best || score > best.score)) best = { set: sets[i], score };
  });
  return best?.set ?? null;
}
