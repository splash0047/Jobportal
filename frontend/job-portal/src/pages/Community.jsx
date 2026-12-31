import { Link } from 'react-router-dom';
import { useState } from 'react';
import { portal } from '../redux/portal';
import { Page, FormError, QueryState } from '../components/UI';
import toast from 'react-hot-toast';

export function Report({ job }) {
  const [report, result] = portal.useCommunityMutation();
  return (
    <details className="workspace">
      <summary>Report a listing</summary>
      {result.isSuccess ? (
        <p role="status">Report received for review.</p>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            report({
              path: 'reports/' + job._id,
              method: 'post',
              data: { reason: e.currentTarget.elements.reason.value },
            });
          }}
        >
          <label>
            What went wrong?
            <select name="reason">
              {[
                'Broken link',
                'Payment request',
                'Misleading listing',
                'Expired opening',
                'Duplicate',
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <button className="btn secondary" disabled={result.isLoading}>
            Submit report
          </button>
          <FormError error={result.error} />
        </form>
      )}
    </details>
  );
}
export function Community({ job, user }) {
  const [open, setOpen] = useState(false);
  const q = portal.useOutcomesQuery(job._id, { skip: !open });
  const [update, result] = portal.useCommunityMutation();
  const data = q.currentData;
  async function change(values) {
    const response = await update({
      path: 'outcomes/' + job._id,
      method: values ? 'put' : 'delete',
      data: values,
    });
    if (!response.error) toast.success(values ? 'Contribution saved' : 'Contribution removed');
  }
  function send(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (!values.lpa) delete values.lpa;
    change(values);
  }
  return (
    <details className="panel pad workspace" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Hiring outcomes at {job.external.company}</summary>
      {open && (
        <QueryState query={q}>
          {data && (
            <div className="stack">
              {data.available ? (
                <>
                  <strong>{data.count} self-reported experiences</strong>
                  <div className="fields">
                    {[
                      ['Average response days', data.days],
                      ['Average rounds', data.rounds],
                      ['Difficulty out of 5', data.difficulty],
                      ['Mean offer in ₹ LPA', data.lpa],
                      ...data.format,
                      ...data.outcome,
                    ]
                      .filter(([, v]) => v != null)
                      .map(([label, n]) => (
                        <div key={label}>
                          <strong>{n}</strong> · {label}
                        </div>
                      ))}
                  </div>
                </>
              ) : (
                <p>
                  Waiting for at least five verified contributors. Each metric needs five responses
                  before publication.
                </p>
              )}
              <p>
                Only aggregates appear here. WorkFlow links your entry to your account to prevent
                duplicates. Your latest submission replaces your previous one for this employer.
              </p>
              {data.mine && (
                <button className="text" disabled={result.isLoading} onClick={() => change(null)}>
                  Remove my contribution
                </button>
              )}
              {user.verified ? (
                <form onSubmit={send} className="stack">
                  <p>
                    First update this job to Interview, Offer or Rejected in{' '}
                    <Link className="text" to="/my-applications">
                      Applications
                    </Link>
                    . Your tracked status is included.
                  </p>
                  <div className="fields">
                    <label>
                      Days to first reply
                      <input name="days" type="number" min="0" max="730" required />
                    </label>
                    <label>
                      Rounds completed
                      <input name="rounds" type="number" min="0" max="20" required />
                    </label>
                    <label>
                      Difficulty (1 easy, 5 hard)
                      <input name="difficulty" type="number" min="1" max="5" required />
                    </label>
                    <label>
                      Interview format
                      <select name="format">
                        {['Assessment', 'Technical', 'HR', 'Panel', 'Other'].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Offer in ₹ LPA (optional)
                      <input name="lpa" type="number" min="0.01" max="1000" step="0.01" />
                    </label>
                  </div>
                  <button className="btn secondary" disabled={result.isLoading}>
                    Share outcome
                  </button>
                </form>
              ) : (
                <Link className="text" to="/profile">
                  Verify your email to contribute
                </Link>
              )}
              <FormError error={result.error} />
            </div>
          )}
        </QueryState>
      )}
    </details>
  );
}
export function Operations() {
  const q = portal.useOpsQuery();
  const [act, state] = portal.useCommunityMutation();
  const data = q.currentData;
  return (
    <Page
      title="Moderation and health"
      subtitle="Private operations dashboard"
      action={
        <button className="btn" onClick={q.refetch}>
          Refresh
        </button>
      }
    >
      <QueryState query={q}>
        {data && (
          <div className="workspace stack">
            <section className="panel pad stack">
              <h2>Reports · {data.reports.length}</h2>
              {data.reports.map((r) => (
                <div className="spread" key={r._id}>
                  <div>
                    <strong>{r.reason}</strong>
                    <p>
                      {r.job ? (
                        <Link className="text" to={'/jobs/' + r.job._id}>
                          {r.job.title} · {r.job.location}
                        </Link>
                      ) : (
                        'Listing removed'
                      )}
                    </p>
                  </div>
                  <div className="row">
                    {['dismiss', 'hide'].map((action) => (
                      <button
                        key={action}
                        disabled={state.isLoading}
                        className="btn secondary"
                        onClick={() =>
                          act({ path: 'reports/' + r._id, method: 'patch', data: { action } })
                        }
                      >
                        {action === 'hide' ? 'Hide listing' : 'Dismiss'}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <FormError error={state.error} />
              <h2>Hidden listings · {data.hidden.length}</h2>
              {data.hidden.map((j) => (
                <div className="spread" key={j._id}>
                  {j.title} · {j.location}
                  <button
                    className="text"
                    disabled={state.isLoading}
                    onClick={() => act({ path: 'restore/' + j._id, method: 'patch' })}
                  >
                    Restore
                  </button>
                </div>
              ))}
            </section>
            <section className="panel pad stack">
              <h2>Recent errors</h2>
              {data.incidents.length === 0 && <p>No recorded errors in the last week.</p>}
              {data.incidents.map((i) => (
                <p key={i._id}>
                  {new Date(i.at).toLocaleString()} · {i.kind} · {i.route} {i.requestId}
                </p>
              ))}
              <h2>Link checks</h2>
              <div className="chips">
                {data.links.map((l) => (
                  <span key={l._id || 'pending'} className="tag">
                    {l._id || 'Pending'} · {l.count}
                  </span>
                ))}
              </div>
              <h2>Employer feeds</h2>
              {data.feeds.map((f) => (
                <div className="spread" key={f._id}>
                  <strong>{f._id}</strong>
                  <span>
                    {f.status} · {f.count ?? '—'} jobs ·{' '}
                    {f.succeededAt ? new Date(f.succeededAt).toLocaleString() : 'Pending'}
                  </span>
                </div>
              ))}
            </section>
          </div>
        )}
      </QueryState>
    </Page>
  );
}
