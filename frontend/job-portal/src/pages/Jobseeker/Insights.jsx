import { Link } from 'react-router-dom';
import { ArrowUpRight, ChartNoAxesCombined, Clock3, GraduationCap } from 'lucide-react';
import { Page, QueryState } from '../../components/UI';
import { portal } from '../../redux/portal';
import { age } from '../../services/format';
const learn = {
  Python: 'https://docs.python.org/3/tutorial/',
  JavaScript: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
  React: 'https://react.dev/learn',
  TypeScript: 'https://www.typescriptlang.org/docs/handbook/intro.html',
  'Node.js': 'https://nodejs.org/en/learn',
  Java: 'https://dev.java/learn/',
  Docker: 'https://docs.docker.com/get-started/',
  SQL: 'https://www.postgresql.org/docs/current/tutorial.html',
  PostgreSQL: 'https://www.postgresql.org/docs/current/tutorial.html',
  Kubernetes: 'https://kubernetes.io/docs/tutorials/',
  MongoDB: 'https://www.mongodb.com/docs/manual/tutorial/',
  Git: 'https://git-scm.com/book/en/v2',
  Azure: 'https://learn.microsoft.com/en-us/training/azure/',
  AWS: 'https://aws.amazon.com/getting-started/',
  'Machine Learning': 'https://developers.google.com/machine-learning/crash-course',
};
function Roles({ title, items, kind }) {
  return (
    <section className="panel pad stack">
      <h2>{title}</h2>
      {!items.length && <p>No matching openings right now.</p>}
      {items.map((j) => (
        <Link className="insight-row" to={'/jobs/' + j.id} key={j.id} state={{ back: '/insights' }}>
          <span>
            <strong>{j.title}</strong>
            <small>
              {j.company} · {j.location}
            </small>
          </span>
          <span>
            {kind === 'match'
              ? j.coverage + '% skills'
              : kind === 'deadline'
                ? new Date(j.deadline).toLocaleString()
                : age(j[kind])}
          </span>
        </Link>
      ))}
    </section>
  );
}
function Lesson({ entry, index, role }) {
  const { skill, count, oneAway } = entry;
  const href = Object.hasOwn(learn, skill)
    ? learn[skill]
    : 'https://www.freecodecamp.org/news/search/?query=' + encodeURIComponent(skill);
  const project = /SQL|MongoDB/i.test(skill)
    ? 'Design a small hiring database and compare query times with and without an index.'
    : /React|CSS|JavaScript|TypeScript/i.test(skill)
      ? 'Build a keyboard-accessible job tracker and test it at phone widths.'
      : /AWS|Docker|Kubernetes|DevOps|Azure/i.test(skill)
        ? 'Package a small API locally, add health checks and document a rollback.'
        : 'Build a small ' +
          (role || 'portfolio') +
          ' project using ' +
          skill +
          '. Document a trade-off and a measurable test result.';
  return (
    <details>
      <summary>
        {index + 1}. {skill} · {count} roles · {oneAway} one skill away
      </summary>
      <div className="stack">
        <p>{project}</p>
        <div className="spread">
          <a className="text" href={href} target="_blank" rel="noreferrer">
            Study {skill} <ArrowUpRight />
          </a>
          <Link className="text" to={'/find-jobs?skill=' + encodeURIComponent(skill)}>
            Explore roles
          </Link>
        </div>
      </div>
    </details>
  );
}
export default function Insights({ user }) {
  const q = portal.useInsightsQuery();
  const data = q.currentData;
  const p = user.preferences || {};
  const a = data?.activity;
  return (
    <Page
      title="My progress"
      subtitle={[p.role || 'All roles', p.location || 'All locations'].join(' · ')}
      action={
        <Link className="btn secondary" to="/profile">
          Edit my goals
        </Link>
      }
    >
      <QueryState query={q}>
        {data && (
          <div className="workspace stack">
            <section className="insight-banner pad panel">
              <div className="row">
                <ChartNoAxesCombined />
                Career overview
              </div>
              <h2>{data.strong} strong skill matches</h2>
              <p>
                {data.capped ? 'Latest ' : ''}
                {data.size} open roles reviewed · {data.assessed} match all academic and experience
                checks found · {data.oneHour} first seen in the past hour
              </p>
              <small>
                Strong matches cover at least 75% of two or more skills, with no outstanding checks
                found or known pay shortfall. Requirements may be incomplete.
              </small>
            </section>
            <div className="metrics">
              {[
                ['Applications', a.applications],
                ['Response rate', a.response == null ? '—' : a.response + '%'],
                ['Shortlisted', a.shortlisted],
                ['Interview stage', a.interview],
                ['Offers', a.offers],
              ].map(([label, n]) => (
                <Link to="/my-applications" className="panel" key={label}>
                  <strong>{n}</strong>
                  <small>{label}</small>
                </Link>
              ))}
            </div>
            <p>
              {a.internal} WorkFlow submissions and {a.external} self-tracked applications. Response
              rate counts current shortlists, interviews, offers and rejections.
            </p>
            <div className="insight-grid">
              <section className="panel pad stack">
                <h2 className="row">
                  <ChartNoAxesCombined />
                  Skills in demand
                </h2>
                <p>
                  Frequency across roles without a known requirement or salary conflict. A check
                  means the skill is in your profile.
                </p>
                {data.demand.map((d) => (
                  <div key={d.skill}>
                    <div className="spread">
                      <strong>
                        {d.skill} {d.known ? '✓' : ''}
                      </strong>
                      <span>{d.count} roles</span>
                    </div>
                    <progress aria-label={d.skill} max={data.demand[0].count} value={d.count} />
                  </div>
                ))}
                {!data.demand.length && (
                  <p>No skill data for these preferences yet. Try a broader target role.</p>
                )}
              </section>
              <section className="panel pad stack">
                <h2 className="row">
                  <GraduationCap />
                  Learning plan
                </h2>
                <p>
                  Start where one more skill would complete the listed skill set for the most roles.
                  This does not guarantee eligibility.
                </p>
                {data.gaps.map((entry, i) => (
                  <Lesson key={entry.skill} entry={entry} index={i} role={p.role} />
                ))}
                {!data.gaps.length && <p>No gaps identified from this sample.</p>}
              </section>
              <Roles title="Top skill matches" items={data.matches} kind="match" />
              <Roles title="Recently discovered" items={data.latest} kind="firstSeenAt" />
              <Roles title="Closing within seven days" items={data.closing} kind="deadline" />
              <Roles title="Reopened this week" items={data.reopened} kind="reopenedAt" />
            </div>
            <Link className="text" to="/alerts">
              <Clock3 />
              Manage alerts
            </Link>
          </div>
        )}
      </QueryState>
    </Page>
  );
}
