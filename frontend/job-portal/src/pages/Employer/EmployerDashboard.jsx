import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { portal } from '../../redux/portal';
import { Page, QueryState, Empty } from '../../components/UI';

export default function Dashboard({ user }) {
  const jobs = portal.usePostingsQuery(),
    stats = portal.useStatsQuery();
  const pending = jobs.data
    ?.filter((job) => job.pendingCount)
    .sort((a, b) => b.pendingCount - a.pendingCount);
  return (
    <Page
      title="Hiring overview"
      subtitle={user.companyProfile?.name || user.name}
      action={
        !user.companyProfile?.name && (
          <Link className="text" to="/company-profile">
            Add company details
          </Link>
        )
      }
    >
      <QueryState query={stats}>
        <div className="metrics">
          {[
            ['Open jobs', 'activeJobs'],
            ['Applications', 'totalApplicants'],
            ['Shortlisted', 'shortlisted'],
          ].map(([label, key]) => (
            <Link
              key={key}
              className="panel pad"
              to={key === 'activeJobs' ? '/manage-jobs' : '/applications'}
            >
              {label}
              <strong>{stats.data?.[key]}</strong>
            </Link>
          ))}
        </div>
      </QueryState>
      <div className="spread heading">
        <h2>Waiting for review</h2>
        <Link className="text" to="/manage-jobs">
          All listings <ArrowRight />
        </Link>
      </div>
      <QueryState query={jobs}>
        <div className="stack">
          {pending?.length ? (
            pending.map((job) => (
              <Link
                key={job._id}
                className="panel pad spread"
                to={'/applications?job=' + job._id + '&status=Applied'}
              >
                <strong>
                  {job.title} {job.closedAt && '(closed)'}
                </strong>
                <span className="text">
                  {job.pendingCount} to review <ArrowRight />
                </span>
              </Link>
            ))
          ) : jobs.data?.length ? (
            <Empty title="All caught up" detail="New applications will appear here." />
          ) : (
            <Empty title="Publish your first role" to="/post-job" label="Create listing" />
          )}
        </div>
      </QueryState>
    </Page>
  );
}
