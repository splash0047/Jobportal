// Only classify wording in the job posting. A topic or junior title alone
// doesn't tell us whether an employer accepts applicants without experience.
function eligibility(title, type, description, fresherEvidence) {
  if (type === 'Internship') return { level: 'intern', evidence: 'Internship' };
  if (/\b(senior|sr|lead|principal|staff|director|head|architect|manager|vp)\b/i.test(title))
    return;
  const text = title + '\n' + description;
  const duration =
    /\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*(?:[-–—]|to)\s*\d+)?\s*\+?\s*(?:years?|yrs?)\b(?:['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,4}experience)?/gi;
  const ranges = [...text.matchAll(duration)].filter(
    (m) =>
      !/\b(?:up to|upto|less than|at most|maximum(?: of)?|max\.?|under|no more than)\s*:?\s*$/i.test(
        text.slice(Math.max(0, m.index - 30), m.index),
      ) &&
      (/experience/i.test(m[0]) ||
        /(?:experience|minimum|required|at least|exp\b)\W{0,8}$/i.test(
          text.slice(Math.max(0, m.index - 30), m.index),
        ) ||
        m.index < title.length),
  );
  const years = ranges.map((m) => (m[1].toLowerCase() === 'one' ? 1 : Number(m[1])));
  if (years.some((n) => !Number.isFinite(n) || n > 1)) return;
  if (
    /\b(?:not (?:open to |for )?|no )freshers?\b|freshers? (?:are )?(?:not|ineligible)/i.test(text)
  )
    return;
  if (years.includes(1)) return { level: 'one', evidence: ranges[years.indexOf(1)][0] };
  const explicit =
    title.match(
      /\b(?:freshers?|(?:fresh|new|recent)\s+grad(?:uate)?s?|graduate (?:engineer )?trainee)\b/i,
    ) ||
    description.match(
      /\b(?:(?:freshers?|(?:fresh|new|recent)\s+grad(?:uate)?s?)\s+(?:are (?:also )?)?(?:welcome|eligible|can apply|encouraged to apply)|no (?:prior |work |professional )*experience (?:needed|required|necessary))\b/i,
    );
  if (years.includes(0) || explicit || fresherEvidence)
    return { level: 'fresher', evidence: explicit?.[0] || fresherEvidence || ranges[0][0] };
}
module.exports = eligibility;
