import PushAlerts from './PushAlerts';
import EmailAlerts from './EmailAlerts';
import { Link, useLocation } from 'react-router-dom';
import { BellPlus, BellRing, Check, Trash2, ArrowUpRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { portal } from '../../redux/portal';
import { Page, Empty, QueryState } from '../../components/UI';
import { publicBoard } from '../../services/publicBoard';
import { levels, date, drives, timing } from '../../services/format';

function LoginLink({ children }) {
  const { pathname, search } = useLocation();
  return (
    <Link className="text" to="/login" state={{ from: pathname + search }}>
      {children}
    </Link>
  );
}

async function change(request, message) {
  try {
    await request.unwrap();
    toast.success(message);
  } catch (err) {
    toast.error(err.message);
  }
}

export function Follow({ user, filters }) {
  const [mutate, state] = portal.useAlertChangeMutation();
  const alerts = portal.useAlertsQuery(undefined, {
    skip: !publicBoard && user?.role !== 'candidate',
    refetchOnMountOrArgChange: false,
  });
  if (user?.role === 'recruiter') return null;
  if (!publicBoard && !user)
    return (
      <LoginLink>
        <BellPlus />
        Sign in for alerts
      </LoginLink>
    );
  const params = Object.fromEntries(
    ['q', 'location', 'skill', 'type', 'level', 'days', 'paid', 'source', 'drive', 'batch', 'time']
      .filter((k) => filters[k])
      .map((k) => [k, filters[k]]),
  );
  if (alerts.isError)
    return (
      <button className="text" onClick={() => alerts.refetch()}>
        Retry alerts
      </button>
    );
  if (alerts.data?.some((a) => JSON.stringify(a.filters) === JSON.stringify(params)))
    return (
      <Link className="text" to="/alerts">
        <BellRing />
        Following search
      </Link>
    );
  return (
    <button
      className="text"
      disabled={state.isLoading || alerts.isLoading}
      onClick={() =>
        change(
          mutate({ method: 'post', params }),
          publicBoard ? 'Alert saved in this browser' : 'In-app alert saved',
        )
      }
    >
      <BellPlus />
      Follow search
    </button>
  );
}

export function Alerts() {
  const query = portal.useAlertsQuery(undefined, {
    pollingInterval: 300000,
    skipPollingIfUnfocused: true,
  });
  const [mutate, state] = portal.useAlertChangeMutation();
  return (
    <Page
      title="Job alerts"
      subtitle={
        'New matches appear here when you visit and every five minutes while the app is open.' +
        (publicBoard ? ' Alerts are saved in this browser only.' : '')
      }
      action={
        <Link className="btn" to="/find-jobs">
          <BellPlus />
          Find roles to follow
        </Link>
      }
    >
      {!publicBoard && <PushAlerts />}
      {!publicBoard && <EmailAlerts />}
      <QueryState query={query}>
        <div className="stack">
          {query.data?.length ? (
            query.data.map(({ _id, filters, count, matches, partial, through }) => {
              const label =
                [
                  filters.q,
                  filters.location,
                  filters.skill,
                  filters.type,
                  levels[filters.level],
                  filters.days && 'Last ' + filters.days + ' days',
                  filters.paid && 'Salary listed',
                  filters.source,
                  drives[filters.drive],
                  timing[filters.time],
                  filters.batch && filters.batch + ' batch',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'All open roles';
              return (
                <article className="panel pad stack" key={_id}>
                  <div className="spread">
                    <h2>{label}</h2>
                    <span className="count">{count} new</span>
                  </div>
                  {partial && <p>Some feeds were unavailable. Counts may be incomplete.</p>}
                  {matches.map((job) => (
                    <Link key={job._id} className="match" to={'/jobs/' + job._id}>
                      <strong>{job.title}</strong>
                      <small>
                        {[job.external?.company, job.location].filter(Boolean).join(' · ')}
                      </small>
                    </Link>
                  ))}
                  <div className="spread">
                    <Link className="text" to={'/find-jobs?' + new URLSearchParams(filters)}>
                      View search <ArrowUpRight />
                    </Link>
                    {count > 0 && (
                      <button
                        className="text"
                        disabled={state.isLoading}
                        onClick={() =>
                          change(
                            mutate({ id: _id, method: 'patch', through }),
                            'Matches marked as read',
                          )
                        }
                      >
                        <Check />
                        Mark all read
                      </button>
                    )}
                    <button
                      className="text"
                      disabled={state.isLoading}
                      onClick={() => change(mutate({ id: _id, method: 'delete' }), 'Alert removed')}
                    >
                      <Trash2 />
                      Remove alert
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <Empty
              title="Follow your first search"
              detail="Choose a city, skill or experience level on the board, then select Follow search."
              to="/find-jobs"
              label="Explore jobs"
            />
          )}
        </div>
      </QueryState>
    </Page>
  );
}

export function TrackButton({ job, user }) {
  const query = portal.useTrackerQuery(undefined, {
    skip: !publicBoard && user?.role !== 'candidate',
    refetchOnMountOrArgChange: false,
  });
  const [mutate, state] = portal.useTrackChangeMutation();
  if (user?.role === 'recruiter') return null;
  if (!publicBoard && !user) return <LoginLink>Sign in to track</LoginLink>;
  if (query.isError)
    return (
      <button className="text" onClick={() => query.refetch()}>
        Retry tracker
      </button>
    );
  if (query.data?.some((a) => a.job?._id === job._id))
    return (
      <Link className="text" to="/my-applications">
        <Check />
        In tracker
      </Link>
    );
  return (
    <button
      className="text"
      disabled={state.isLoading || query.isLoading}
      onClick={() =>
        change(
          mutate({ id: job._id, method: 'put' }),
          publicBoard ? 'Tracked in this browser' : 'Added to applications',
        )
      }
    >
      <Check />I applied
    </button>
  );
}

export function ExternalList() {
  const query = portal.useTrackerQuery();
  const [mutate, state] = portal.useTrackChangeMutation();
  return (
    <section className="stack external-list">
      <h2>External applications</h2>
      <p>
        Only applications you mark “I applied” appear here. You update their status yourself.
        {publicBoard ? ' Saved in this browser only.' : ''}
      </p>
      <QueryState query={query}>
        {query.data?.length ? (
          query.data.map(({ job, createdAt, status, _id, available }) => {
            const active =
              job &&
              available !== false &&
              !job.closedAt &&
              !(Date.parse(job.external?.expiresAt) <= Date.now());
            return (
              <article className="panel pad stack" key={_id}>
                <div className="spread">
                  <div>
                    <h3>
                      {active ? (
                        <Link className="text tracked-title" to={'/jobs/' + job._id}>
                          {job.title}
                        </Link>
                      ) : (
                        job?.title || 'Listing unavailable'
                      )}
                    </h3>
                    <p>
                      {job?.external?.company} · {job?.location}
                      {!active && ' · Listing unavailable'}
                    </p>
                  </div>
                  {job && (
                    <label>
                      Status
                      <select
                        aria-label={'Status for ' + job.title}
                        value={status}
                        disabled={state.isLoading}
                        onChange={(e) =>
                          change(
                            mutate({ id: job._id, method: 'patch', status: e.target.value }),
                            'Status updated',
                          )
                        }
                      >
                        {['Applied', 'Interview', 'Offer', 'Rejected', 'Withdrawn'].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="spread">
                  <p>Recorded {date(createdAt)}</p>
                  {job && (
                    <button
                      className="text"
                      disabled={state.isLoading}
                      onClick={() =>
                        change(mutate({ id: job._id, method: 'delete' }), 'Removed from tracker')
                      }
                    >
                      <Trash2 />
                      Remove from tracker
                    </button>
                  )}
                </div>
              </article>
            );
          })
        ) : (
          <Empty
            title="No external applications yet"
            detail="After applying on an employer’s site, select I applied on the listing."
            to="/find-jobs"
            label="Explore jobs"
          />
        )}
      </QueryState>
    </section>
  );
}
