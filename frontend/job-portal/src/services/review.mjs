const stop = new Set(
  'they your their that this with have will from which what into about across these more role them join help working team years experience ability skills including strong should must position company customers within highly using work other through looking such being well part both where build here opportunity relevant required requirements people application applications'.split(
    ' ',
  ),
);
function terms(text) {
  const map = new Map();
  for (const term of text.toLowerCase().match(/[a-z][a-z0-9.+#-]{2,}/g) || []) {
    const word = term.replace(/[.-]+$/, '');
    if (!stop.has(word)) map.set(word, (map.get(word) || 0) + 1);
  }
  return map;
}
// Local TF-IDF over the posting and the applicant's own project lines.
// Scores compare lexical evidence only, never likelihood of selection.
export function review(text, job) {
  const topics = job.external?.topics || job.skillsRequired || [];
  const known = topics.filter((s) =>
    new RegExp(
      '(?:^|[^a-z0-9])' + s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&') + '(?![a-z0-9])',
      'i',
    ).test(text),
  );
  const notes = [];
  if (text.trim().length < 80)
    notes.push(
      'Little readable text. Export a selectable PDF and check reading order before submitting externally.',
    );
  if (!/\S+@\S+\.\w+/.test(text)) notes.push('Check that your contact email is readable.');
  if (!/\b(?:projects?|experience|internships?)\b/i.test(text))
    notes.push('Use a Projects or Experience heading so your work is easy to find.');
  if (!/\b\d+(?:\.\d+)?\s*(?:%|users|requests|seconds|ms\b|hours|transactions)/i.test(text))
    notes.push('Where you measured a result, include its scale, baseline and outcome.');
  const lines = text
    .split(/\n|[.!?]\s+/)
    .filter((l) => l.length > 20 && l.length < 350 && !l.includes('@'))
    .slice(0, 300);
  const documents = [terms([job.title, job.description, ...topics].join(' ')), ...lines.map(terms)];
  const freq = new Map();
  for (const doc of documents)
    for (const word of doc.keys()) freq.set(word, (freq.get(word) || 0) + 1);
  const vectors = documents.map((doc) => {
    const vec = new Map();
    let norm = 0;
    for (const [w, count] of doc) {
      const weight =
        (1 + Math.log(count)) * (1 + Math.log((1 + documents.length) / (1 + freq.get(w))));
      vec.set(w, weight);
      norm += weight ** 2;
    }
    for (const [w, v] of vec) vec.set(w, v / Math.sqrt(norm));
    return vec;
  });
  const [target, ...samples] = vectors;
  const strongest = samples
    .map((vec, i) => ({
      line: lines[i],
      score: [...vec].reduce((sum, [w, v]) => sum + v * (target.get(w) || 0), 0),
    }))
    .sort((a, b) => b.score - a.score)[0];
  const words = terms(text);
  const keywords = [...target]
    .filter(([w]) => w.length >= 4 && !words.has(w) && documents[0].get(w) > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([w]) => w);
  return {
    score: topics.length ? Math.round((known.length * 100) / topics.length) : null,
    known,
    missing: topics.filter((t) => !known.includes(t)),
    keywords,
    notes,
    line: strongest?.score > 0.06 ? strongest.line : null,
  };
}
