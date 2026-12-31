export const types = ['Full-time', 'Part-time', 'Contract', 'Internship'];
export const company = (job) =>
  job.external?.company ||
  job.recruiterId?.companyProfile?.name ||
  job.recruiterId?.name ||
  'Employer';
export const date = (value) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export function age(value) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value)) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  if (minutes < 43200) return Math.floor(minutes / 1440) + 'd ago';
  return date(value);
}
export const list = (value) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
export const levels = {
  fresher: 'Freshers / 0 years',
  intern: 'Internships',
  one: '1 year minimum',
};

export const drives = {
  all: 'All drives and student opportunities',
  drive: 'Hiring drives',
  offcampus: 'Off-campus',
  graduate: 'Graduate programmes',
  internship: 'Internships',
  ppo: 'Pre-placement offers',
  walkin: 'Walk-in interviews',
  assessment: 'Open assessments',
  apprentice: 'Apprenticeships',
};
export const timing = {
  hour: 'Discovered this hour',
  deadline: 'Closing in seven days',
  reopened: 'Reopened this week',
};
