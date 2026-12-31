// Do not infer a campus drive merely from junior seniority.
module.exports = function drives(title, type, description = '') {
  const tags = [];
  const text = title + '\n' + description;
  for (const [tag, re] of [
    [
      'drive',
      /\b(off[- ]campus|(?:hiring|recruitment|placement) drive|mass hiring|pooled campus)/i,
    ],
    ['walkin', /\bwalk[- ]?in (?:interview|drive|recruitment)/i],
    [
      'assessment',
      /\b(?:open coding challenge|hiring challenge|open assessment|hiring hackathon)\b/i,
    ],
    ['apprentice', /\bapprentice(?:ship|s)?\b/i],
    [
      'graduate',
      /\b(?:graduate (?:engineer |management )?trainee|new grad(?:uate)?s?|graduate programme?|campus hire)\b/i,
    ],
    ['ppo', /\b(?:PPO|pre[- ]placement offer|internship.to.full.time)\b/i],
  ]) {
    const match = text.match(re);
    if (
      match &&
      !/\b(?:no|without|not a|not eligible for)\s*$/i.test(
        text.slice(Math.max(0, match.index - 30), match.index),
      )
    )
      tags.push({ tag, evidence: match[0] });
  }
  if (type === 'Internship') tags.push({ tag: 'internship', evidence: type });
  return tags;
};
