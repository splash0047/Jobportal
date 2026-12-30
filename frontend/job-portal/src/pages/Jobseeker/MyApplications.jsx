import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { portal } from '../../redux/portal';
import { Page, QueryState, Empty, Status } from '../../components/UI';
import ChatWindow from '../../components/ChatWindow';
import { company, date } from '../../services/format';

export default function Tracker({ user }) {
  const query = portal.useApplicationsQuery(undefined, {
    pollingInterval: 60000,
    skipPollingIfUnfocused: true,
  });
  const [peer, chat] = useState(null);
  return (
    <Page title="Applications" subtitle="Track decisions and contact the recruiter for each role.">
      <QueryState query={query}>
        <div className="stack">
          {query.data?.length ? (
            query.data.map((a) => (
              <article className="panel pad stack" key={a._id}>
                <div className="spread">
                  <h2>
                    {a.jobId ? (
                      <Link to={'/jobs/' + a.jobId._id} state={{ back: '/my-applications' }}>
                        {a.jobId.title}
                      </Link>
                    ) : (
                      'Listing unavailable'
                    )}
                  </h2>
                  <Status value={a.status} />
                </div>
                <p>
                  {company(a)} · {a.jobId?.location}{' '}
                  {a.jobId?.closedAt && ' · Closed to new applications'}
                </p>
                <div className="spread">
                  <p>
                    Applied {date(a.createdAt)} · Last updated {date(a.updatedAt)}
                  </p>
                  {a.recruiterId && (
                    <button className="text" onClick={() => chat(a.recruiterId)}>
                      <MessageSquare />
                      Message recruiter
                    </button>
                  )}
                </div>
              </article>
            ))
          ) : (
            <Empty
              title="No applications yet"
              detail="Submitted applications and decisions will appear here."
              to="/find-jobs"
              label="Explore jobs"
            />
          )}
        </div>
      </QueryState>
      {peer && <ChatWindow key={peer._id} user={user} peer={peer} close={() => chat(null)} />}
    </Page>
  );
}
