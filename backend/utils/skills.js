function uniqueSkills(values = []) {
  const labels = new Map();
  for (const value of values) {
    const label = value.trim();
    if (label && !labels.has(label.toLowerCase())) labels.set(label.toLowerCase(), label);
  }
  return [...labels.values()];
}

function coverage(required, supplied = []) {
  const skills = new Set(supplied.map((skill) => skill.trim().toLowerCase()));
  const requirements = uniqueSkills(required);
  const matchedSkills = requirements.filter((s) => skills.has(s.toLowerCase()));
  return {
    matchedSkills,
    matchScore: requirements.length ? (matchedSkills.length * 100) / requirements.length : 0,
  };
}

module.exports = { uniqueSkills, coverage };
