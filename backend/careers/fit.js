// Extract short, auditable evidence from the complete posting before excerpting it.
// A criterion we cannot interpret stays unknown. Never invent thresholds.
const rules = {
  year: /(?:\b(?:graduation year|year of (?:graduation|passing)|YOP|passing out in|graduating in|batch(?: of)?|class of)\s*[:–-]?\s*((?:20\d\d)(?:\s*(?:,|\/|or|and|&)\s*20\d\d)*)|\b(20\d\d(?:\s*(?:,|\/|or|and|&)\s*20\d\d)*)\s+(?:batch(?:es)?|graduates)\b)/i,
  cgpa: /(?:\b(?:minimum|min\.?|at least)\s+(?:cgpa\s*(?:of|:)?\s*)?(\d(?:\.\d+)?)\s*(?:\/10\s*)?CGPA\b|\bCGPA\s*(?:of at least|>=|≥|minimum|of|:)\s*(\d(?:\.\d+)?)(?![\d.]| *\/ *4)|\b(\d(?:\.\d+)?)\s*CGPA\s+(?:and above|or higher)\b)/i,
  percent:
    /\b(?:minimum|at least)\s+(\d{2,3}(?:\.\d+)?)\s*%\s*(?:marks|aggregate|in graduation|throughout academics)/i,
  backlogs: /\b(?:no|zero|0)\s+(?:active |pending |standing )?(?:backlogs?|arrears?)\b/i,
  years:
    /\b(\d{1,2}(?:\.\d+)?)\s*(?:\+|(?:-|–|to)\s*\d+)?\s*(?:years?|yrs?)['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,3}experience\b/i,
  degree:
    /\b(?:eligible degrees?|degree(?=\s*:)|degrees? required|qualification|must have (?:a )?(?:degree in)?)\s*[:–-]?\s*((?:B\.?Tech|B\.?E|M\.?Tech|BCA|MCA|B\.?Sc|M\.?Sc)\b(?:\s*(?:,|\/|or|and|&)\s*(?:B\.?Tech|B\.?E|M\.?Tech|BCA|MCA|B\.?Sc|M\.?Sc)\b)*)/i,
  branch:
    /\b(?:eligible branches|branches|speciali[sz]ation|branch)\s*[:–-]\s*([a-z][a-z &/,.-]{1,95})/i,
};
const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const branchAliases = new Map([
  ['computerscienceandengineering', 'cse'],
  ['informationtechnology', 'it'],
  ['electronicsandcommunicationengineering', 'ece'],
  ['electricalandelectronicsengineering', 'eee'],
]);
function comparable(key, text) {
  if (key !== 'branch') return norm(text);
  const value = norm(String(text).replace(/&/g, 'and'));
  return branchAliases.get(value) || value;
}
function branches(value) {
  // Preserve conjunctions inside degree names, split lists of abbreviations.
  return value
    .split(/\s*(?:,|\/|\bor\b)\s*/i)
    .flatMap((part) => {
      const items = part.split(/\s*(?:\band\b|&)\s*/i);
      return items.every((s) => /^[A-Z]{2,6}$/.test(s.trim())) ? items : [part.trim()];
    })
    .filter(Boolean);
}
function extract(text = '') {
  const out = [];
  const lines = text
    .split(/[\n;]|(?<=[.!?])\s+(?=[A-Z])/)
    .map((x) => x.trim())
    .filter(Boolean);
  for (const [key, re] of Object.entries(rules)) {
    const found = [];
    for (const line of lines) {
      if (
        /\b(?:preferred|optional|desirable|not required|not mandatory|nice to have|equivalent|ideally|bonus)\b/i.test(
          line,
        )
      )
        continue;
      const match = re.exec(line);
      if (!match) continue;
      if (key === 'cgpa' && /\/\s*4\b/.test(line)) continue;
      if (key === 'year' && /20\d\d\s*[-–]\s*20\d\d/.test(line)) continue;
      if (
        key === 'years' &&
        /\b(?:up to|upto|less than|at most|maximum|max|under|no more than)\b/i.test(line)
      )
        continue;
      const value = match[1] || match[2] || match[3];
      const values =
        key === 'backlogs'
          ? ['0']
          : key === 'branch'
            ? branches(value)
            : value.split(/\s*(?:,|\/|\bor\b|\band\b|&)\s*/i).filter(Boolean);
      found.push({ key, values, evidence: line.length <= 215 ? line : match[0] });
    }
    // Avoid choosing between conflicting or alternative requirements.
    if (found.length && found.every((x) => x.values.join() === found[0].values.join()))
      out.push(found[0]);
  }
  return out;
}
const names = {
  year: 'Graduation year',
  degree: 'Degree',
  branch: 'Branch',
  cgpa: 'CGPA',
  percent: 'Percentage',
  backlogs: 'Backlogs',
  years: 'Experience',
};
function evaluate(job, p = {}, skills = []) {
  const criteria = job.criteria?.length ? job.criteria : extract(job.description);
  const checks = Object.keys(names).map((key) => {
    const rule = criteria.find((c) => c.key === key);
    let status = 'Not stated';
    if (rule) {
      const val = p[key];
      const ok = ['year', 'degree', 'branch'].includes(key)
        ? rule.values.some((s) => comparable(key, s) === comparable(key, val))
        : key === 'backlogs'
          ? Number(val) === 0
          : Number(val) >= Number(rule.values[0]);
      status = val == null || val === '' ? 'Add to profile' : ok ? 'Match' : 'Review';
    }
    return { label: names[key], status, evidence: rule?.evidence };
  });
  const topics = job.external?.topics || job.skillsRequired || [];
  const known = new Set(skills.map((s) => s.toLowerCase()));
  const missing = topics.filter((s) => !known.has(s.toLowerCase()));
  const coverage = topics.length ? Math.round(100 * (1 - missing.length / topics.length)) : null;
  const location = [job.location, job.external?.workplace].filter(Boolean).join(' · ');
  const place = p.location ? location.toLowerCase().includes(p.location.toLowerCase()) : null;
  const range = job.salary?.match(/(\d+(?:\.\d+)?)\s*(?:[-–]\s*(\d+(?:\.\d+)?))?\s*LPA\b/i);
  const pay = p.salary != null && range ? Number(range[2] || range[1]) >= p.salary : null;
  const conflicts = checks.filter((c) => c.status === 'Review').length;
  const confirmed = checks.filter((c) => c.status === 'Match').length;
  const gaps = checks.filter((c) => c.status === 'Add to profile').length;
  return {
    checks,
    coverage,
    missing,
    topics,
    place,
    pay,
    location,
    conflicts,
    confirmed,
    gaps,
    label: conflicts
      ? 'Review requirements'
      : gaps
        ? 'Complete your profile'
        : confirmed
          ? 'Listed checks match'
          : 'Requirements unclear',
  };
}
module.exports = { extract, evaluate };
