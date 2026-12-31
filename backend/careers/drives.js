// Do not infer a campus drive merely from junior seniority.
module.exports = function drives(title, type, description = '') {
  const tags = [];
  const recruiting =
    /\b(?:talent acquisition|recruit(?:ers?|ment|ing)|human resources|HR|sourcing specialist)\b/i.test(
      title,
    );
  const text = title + '\n' + description;
  for (const [tag, re] of [
    [
      'drive',
      /\b(off[- ]?campus(?: (?:hiring|recruitment|placement))?(?: drives?)?|(?:hiring|recruitment|placement|online) drives?|mass hiring|pooled campus)\b/i,
    ],
    ['offcampus', /\boff[- ]?campus(?: (?:hiring|recruitment|placement))?(?: drives?)?\b/i],
    ['walkin', /\bwalk[- ]?in (?:interviews?|drives?|recruitment)\b/i],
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
    // A recruiter may be asked to organise an event for other candidates.
    // Evaluate each occurrence so an actual invitation can still follow a duty.
    for (const match of text.matchAll(new RegExp(re.source, 'gi'))) {
      const prefix = text
        .slice(Math.max(0, match.index - 115), match.index)
        .split(/[.!?;\n]/)
        .at(-1);
      if (
        /\b(?:no|without|not(?: an?)?|not eligible for|does not (?:offer|include))\s*$/i.test(
          prefix,
        )
      )
        continue;
      const after = text.slice(match.index + match[0].length, match.index + match[0].length + 70);
      if (
        ['offcampus', 'drive'].includes(tag) &&
        (/\b(?:on[- ]campus only|campus applicants only)\b/i.test(text) ||
          /^\s+(?:(?:is|are)\s+)?(?:closed|cancelled|canceled|not open)\b/i.test(after))
      )
        continue;
      if (
        tag === 'ppo' &&
        (/\b(?:no|without|not|never)\s+(?:\w+\s+){0,4}$/i.test(prefix) ||
          /^\s*[:–-]?\s*(?:(?:is|are|will|can|may|does)\s+)?(?:not\b|no\b|unavailable\b|won't\b|isn't\b|cannot\b)/i.test(
            after,
          ))
      )
        continue;
      if (
        ['drive', 'offcampus', 'walkin', 'assessment'].includes(tag) &&
        match.index > title.length
      ) {
        const invitation =
          /\b(?:attend|join|register for|apply (?:for|through)|invited to|participate in)\s+(?:(?:our|the|this|a|an|upcoming|open)\s+)*$/i.test(
            prefix,
          );
        const duty =
          /\b(?:support|help|assist|organis|organiz|conduct|coordinat|facilitat|manag|plan|execut|arrang|host|lead|oversee|run|handl)\w*\b/i.test(
            prefix,
          );
        if (!invitation && (recruiting || duty)) continue;
      }
      tags.push({ tag, evidence: match[0] });
      break;
    }
  }
  if (type === 'Internship') tags.push({ tag: 'internship', evidence: type });
  return tags;
};
