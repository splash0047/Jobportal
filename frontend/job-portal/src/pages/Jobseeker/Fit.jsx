import { Link } from 'react-router-dom';
import { portal } from '../../redux/portal';
import { QueryState } from '../../components/UI';
import { ListChecks } from 'lucide-react';
const numbers = {
  year: ['Graduation year', 1950, 2100, 1],
  years: ['Experience in years', 0, 80, 0.1],
  cgpa: ['CGPA out of 10', 0, 10, 0.01],
  percent: ['Aggregate percentage', 0, 100, 0.01],
  backlogs: ['Active backlogs', 0, 100, 1],
  salary: ['Target pay in ₹ LPA', 0, 10000, 0.01],
};
export function Preferences({ prefs = {} }) {
  return (
    <details className="workspace">
      <summary>Academics and job preferences</summary>
      <p>
        Optional and private. Leave unknown values blank. These details help compare postings and
        are hidden from recruiters.
      </p>
      <div className="fields">
        {Object.entries({
          role: 'Target role',
          location: 'Preferred city or remote',
          degree: 'Degree',
          branch: 'Branch',
        }).map(([name, label]) => (
          <label key={name}>
            {label}
            <input name={name} maxLength={80} defaultValue={prefs[name] || ''} />
          </label>
        ))}
        {Object.entries(numbers).map(([name, [label, min, max, step]]) => (
          <label key={name}>
            {label}
            <input
              type="number"
              name={name}
              min={min}
              max={max}
              step={step}
              defaultValue={prefs[name] ?? ''}
            />
          </label>
        ))}
      </div>
    </details>
  );
}
export function Fit({ job }) {
  const query = portal.useFitQuery(job._id);
  const data = query.currentData;
  return (
    <section className="workspace stack">
      <h2 className="row">
        <ListChecks />
        Your eligibility
      </h2>
      <QueryState query={query}>
        {data && (
          <>
            <div className="spread">
              <strong>{data.label}</strong>
              <Link className="text" to="/profile" state={{ from: '/jobs/' + job._id }}>
                Edit preferences
              </Link>
            </div>
            <p>
              Only explicit requirements we could read are checked. Confirm the full posting before
              deciding.
            </p>
            <dl className="checks">
              {data.checks.map((c) => (
                <div key={c.label}>
                  <dt>{c.label}</dt>
                  <dd
                    className={
                      c.status === 'Match' ? 'positive' : c.status === 'Review' ? 'error' : ''
                    }
                  >
                    {c.status === 'Not stated' ? 'Unknown' : c.status}
                  </dd>
                  {c.evidence && <dd className="evidence">“{c.evidence}”</dd>}
                </div>
              ))}
            </dl>
            {data.place !== null && (
              <p>
                Location · {data.place ? 'Matches preference' : 'Check location'} · {data.location}
              </p>
            )}
            {data.pay !== null && (
              <p>
                Listed pay · {data.pay ? 'Within target range' : 'Below your target'} · {job.salary}
              </p>
            )}
            {data.coverage != null && (
              <div className="stack">
                <strong>{data.coverage}% skill overlap</strong>
                <progress value={data.coverage} max="100" aria-label="Profile skill overlap" />
                <p>
                  {data.missing.length
                    ? 'Not in your profile — ' + data.missing.join(', ')
                    : 'Your profile includes all identified skills.'}{' '}
                  {job.external ? 'Mentions can include optional skills.' : ''}
                </p>
              </div>
            )}
          </>
        )}
      </QueryState>
    </section>
  );
}
