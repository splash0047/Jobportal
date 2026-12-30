import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageSquare, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { portal } from '../../redux/portal';
import { Page, QueryState, Empty, Status, FormError } from '../../components/UI';
import { openResume } from '../../services/resume';
import { date } from '../../services/format';
import ChatWindow from '../../components/ChatWindow';

const statuses = ['Applied', 'Shortlisted', 'Rejected'];
function Applicant({ app, chat }) {
  const [review, result] = portal.useReviewMutation();
  const candidate = app.candidateId;
  async function decide(status) {
    const res = await review({ id: app._id, status, previousStatus: app.status });
    if (res.data) toast.success('Status updated to ' + status);
    else toast.error(res.error.message);
  }
  return (
    <article className="panel pad stack">
      <div className="spread">
        <div>
          <h2>{candidate?.name || 'Former candidate'}</h2>
          <p>
            {candidate?.email} · Applied {date(app.createdAt)}
          </p>
        </div>
        <Status value={app.status} />
      </div>
      {candidate?.profile?.bio && <p className="prose">{candidate.profile.bio}</p>}
      <p>
        <strong>{Math.round(app.matchScore)}% skill overlap at submission</strong>
        {app.matchedSkills?.length ? ' · ' + app.matchedSkills.join(', ') : ''}
      </p>
      {!!candidate?.profile?.skills?.length && (
        <p>Current profile · {candidate.profile.skills.join(', ')}</p>
      )}
      <div className="spread">
        <div className="row">
          {app.hasResume && (
            <button className="text" onClick={() => openResume('/resume/applications/' + app._id)}>
              <FileText />
              Résumé
            </button>
          )}
          {candidate && (
            <button className="text" onClick={() => chat(candidate)}>
              <MessageSquare />
              Message
            </button>
          )}
        </div>
        <div className="row">
          {statuses
            .filter((status) => status !== app.status)
            .map((status) => (
              <button
                key={status}
                disabled={result.isLoading}
                className={status === 'Shortlisted' ? 'btn' : 'btn secondary'}
                onClick={() => decide(status)}
              >
                {{ Applied: 'Reset to applied', Shortlisted: 'Shortlist', Rejected: 'Reject' }[status]}
              </button>
            ))}
        </div>
      </div>
      <FormError error={result.error} />
    </article>
  );
}

export default function Review({ user }) {
  const [params, set] = useSearchParams();
  const jobs = portal.usePostingsQuery();
  const selected = params.has('job')
    ? jobs.data?.find((job) => job._id === params.get('job'))
    : jobs.data?.[0];
  const query = portal.useApplicantsQuery(selected?._id, { skip: !selected });
  const [peer, chat] = useState(null);
  const status = params.get('status') || '';
  const rows = query.currentData?.filter((app) => !status || app.status === status);
  return (
    <Page
      title="Applicants"
      subtitle="Skill overlap counts exact matches against the role’s required skills. Review the résumé before deciding."
    >
      <QueryState query={jobs}>
        {selected ? (
          <>
            <div className="row toolbar">
              <select
                aria-label="Choose listing"
                value={selected._id}
                onChange={(e) => {
                  chat(null);
                  set({ job: e.target.value });
                }}
              >
                {jobs.data.map((job) => (
                  <option key={job._id} value={job._id}>
                    {job.title} · {job.location} {job.closedAt ? '(closed)' : ''}
                  </option>
                ))}
              </select>
              <select
                aria-label="Application status"
                value={status}
                onChange={(e) => set({ job: selected._id, status: e.target.value })}
              >
                <option value="">All statuses</option>
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <QueryState query={query}>
              <div className="stack">
                {rows?.length ? (
                  rows.map((app) => <Applicant key={app._id} app={app} chat={chat} />)
                ) : (
                  <Empty
                    title={status ? 'No applications with this status' : 'No applications yet'}
                    detail={
                      status
                        ? 'Select all statuses to see every applicant.'
                        : 'Candidates will appear here after applying.'
                    }
                  />
                )}
              </div>
            </QueryState>
          </>
        ) : jobs.data?.length ? (
          <Empty
            title="Listing unavailable"
            detail="Choose one of your own listings."
            to="/manage-jobs"
            label="Your listings"
          />
        ) : (
          <Empty title="No listings yet" to="/post-job" label="Post a job" />
        )}
      </QueryState>
      {peer && <ChatWindow key={peer._id} user={user} peer={peer} close={() => chat(null)} />}
    </Page>
  );
}
