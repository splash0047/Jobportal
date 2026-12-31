import { Community, Report } from '../Community';
import Practice from './Practice';
import { ResumeReview } from './ResumeReview';
import { Fit } from './Fit';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { portal } from '../../redux/portal';
import { company, date } from '../../services/format';
import { QueryState, FormError } from '../../components/UI';
import { ExternalApply, Monogram, BookmarkButton, Meta } from './Components/JobCard';
import { openResume } from '../../services/resume';

import { TrackButton } from './CareerTools';
function CareerSite({ job, user }) {
  const e = job.external;
  const unavailable =
    job.closedAt || Date.parse(e.deadline) <= Date.now() || Date.parse(e.expiresAt) <= Date.now();
  return (
    <>
      <h2>{unavailable ? 'Opening unavailable' : 'Apply externally'}</h2>
      <p>
        {unavailable
          ? 'This listing closed or could no longer be confirmed.'
          : 'Complete your application on ' +
            (e.provider === 'Amazon'
              ? 'Amazon Jobs.'
              : e.provider === 'Jooble'
                ? 'the provider’s site.'
                : e.company + '’s ' + e.provider + ' page.')}
      </p>
      <ExternalApply job={job} />
      <p>
        WorkFlow can’t see submissions on other sites. After submitting, mark this role as applied
        to track it here.
      </p>
      {!unavailable && <TrackButton job={job} user={user} />}
      <small>
        Source: {e.provider} · Last seen {new Date(e.checkedAt).toLocaleString()}
      </small>
    </>
  );
}
function Apply({ job, user }) {
  const { pathname, state } = useLocation();
  const apps = portal.useApplicationsQuery(undefined, { skip: user?.role !== 'candidate' });
  const [apply, result] = portal.useApplyMutation();
  const existing = apps.currentData?.find((a) => a.jobId?._id === job._id);
  if (user?.role === 'recruiter')
    return user._id === job.recruiterId?._id ? (
      <Link className="btn" to={'/applications?job=' + job._id}>
        Review applicants
      </Link>
    ) : (
      <p>Only candidate accounts can apply.</p>
    );
  if (existing || result.isSuccess)
    return (
      <>
        <h2>{existing?.status || 'Applied'}</h2>
        <Link className="text" to="/my-applications">
          Track application
        </Link>
      </>
    );
  if (job.closedAt) return <p>Applications are closed for this role.</p>;
  if (!user)
    return (
      <Link className="btn" to="/login" state={{ from: pathname, back: state?.back }}>
        Sign in to apply
      </Link>
    );
  if (user.resumeEnabled === false)
    return (
      <p>
        Applications here need résumé storage, which is disabled. External roles still accept
        applications on the employer’s site.
      </p>
    );
  return (
    <QueryState query={apps}>
      <h2>Your application</h2>
      {user.hasResume ? (
        <>
          <p>The recruiter will receive your current PDF, contact details and profile.</p>
          <button className="text" onClick={() => openResume('/resume/mine')}>
            Check attached résumé
          </button>
          <button
            className="btn"
            disabled={result.isLoading || apps.isFetching}
            onClick={async () => {
              const res = await apply(job._id);
              if (res.data) toast.success('Application submitted');
            }}
          >
            {result.isLoading ? 'Submitting…' : 'Submit application'}
          </button>
          <FormError error={result.error} />
        </>
      ) : (
        <p>Upload a PDF résumé to apply for this position.</p>
      )}
      <Link
        className={user.hasResume ? 'text' : 'btn'}
        to="/profile"
        state={{ from: pathname, back: state?.back }}
      >
        {user.hasResume ? 'Update profile' : 'Upload résumé'}
      </Link>
    </QueryState>
  );
}
export default function Details({ user }) {
  const { jobId } = useParams(),
    { state } = useLocation();
  const query = portal.useJobQuery(jobId),
    job = query.currentData;
  const org = job?.recruiterId?.companyProfile;
  const known = user?.profile?.skills?.map((s) => s.toLowerCase()) || [];
  return (
    <div className="wrap page">
      <Link className="text back" to={state?.back || '/find-jobs'}>
        <ArrowLeft />
        Back to jobs
      </Link>
      <QueryState query={query}>
        {job && (
          <div className="columns">
            <article className="panel pad stack">
              <div className="spread">
                <div className="row">
                  <Monogram name={company(job)} />
                  <div>
                    <strong>{company(job)}</strong>
                    <p>
                      {job.external && !job.external.publishedAt ? 'First seen' : 'Posted'}{' '}
                      {date(job.createdAt)}
                    </p>
                  </div>
                </div>
                <BookmarkButton job={job} user={user} />
              </div>
              <h1>{job.title}</h1>
              <Meta job={job} />
              {job.feeWarning && (
                <p className="error" role="alert">
                  Payment language detected. Verify the employer independently and never pay to
                  apply.
                </p>
              )}
              {job.linkCheck?.checkedAt && (
                <p>
                  Application link ·{' '}
                  {job.linkCheck.status === 'reachable'
                    ? 'Page responded'
                    : job.linkCheck.status === 'missing'
                      ? 'Page may be unavailable'
                      : 'Could not confirm'}{' '}
                  · {new Date(job.linkCheck.checkedAt).toLocaleString()}
                </p>
              )}
              {job.external?.deadline && (
                <p>Apply before {new Date(job.external.deadline).toLocaleString()}</p>
              )}
              {job.drives?.length > 0 && (
                <p>Opportunity evidence · {job.drives.map((d) => d.evidence).join(' · ')}</p>
              )}
              {job.eligibility && (
                <p>
                  From the listing — “{job.eligibility.evidence}”. Check all requirements with the
                  employer.
                </p>
              )}
              <hr />
              {!!(job.external?.topics || job.skillsRequired).length && (
                <>
                  <h2>{job.external ? 'Mentioned in the listing' : 'Required skills'}</h2>
                  <div className="chips">
                    {(job.external?.topics || job.skillsRequired).map((s, i) => {
                      const match = known.includes(s.toLowerCase());
                      return (
                        <span key={i} className={'tag ' + (match ? 'known' : '')}>
                          {match && <Check />}
                          {s}
                        </span>
                      );
                    })}
                  </div>
                  {user?.role === 'candidate' && (
                    <p>
                      Checks show exact matches with your profile. You can apply with missing
                      skills.
                    </p>
                  )}
                </>
              )}
              {user?.role === 'candidate' && <Fit job={job} />}
              {user?.role === 'candidate' && <ResumeReview key={job._id} job={job} />}
              <h2>{job.external ? 'From the posting' : 'About the role'}</h2>
              <p className="prose">{job.description}</p>
              {org?.description && (
                <>
                  <h2>About {org.name}</h2>
                  <p className="prose">{org.description}</p>
                </>
              )}
              {/^https?:\/\//i.test(org?.website) && (
                <a className="text" href={org.website} target="_blank" rel="noreferrer">
                  Company website ↗
                </a>
              )}
              {user?.role === 'candidate' && job.external && (
                <Community key={job._id} job={job} user={user} />
              )}
            </article>
            <aside className="panel pad stack">
              {job.external ? (
                <CareerSite job={job} user={user} />
              ) : (
                <Apply key={jobId} job={job} user={user} />
              )}
              {user?.role === 'candidate' && <Practice key={job._id} job={job} />}
              {user && <Report key={job._id} job={job} />}
            </aside>
          </div>
        )}
      </QueryState>
    </div>
  );
}
