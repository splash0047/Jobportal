import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { portal } from '../../redux/portal';
import { company, date } from '../../services/format';
import { QueryState, FormError } from '../../components/UI';
import { Monogram, BookmarkButton, Meta } from './Components/JobCard';
import { openResume } from '../../services/resume';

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
                    <p>Posted {date(job.createdAt)}</p>
                  </div>
                </div>
                <BookmarkButton job={job} user={user} />
              </div>
              <h1>{job.title}</h1>
              <Meta job={job} />
              <hr />
              <h2>Required skills</h2>
              <div className="chips">
                {job.skillsRequired.map((s, i) => {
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
                <p>Checks show exact matches with your profile. You can apply with missing skills.</p>
              )}
              <h2>About the role</h2>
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
            </article>
            <aside className="panel pad stack">
              <Apply key={jobId} job={job} user={user} />
            </aside>
          </div>
        )}
      </QueryState>
    </div>
  );
}
