import { useState } from 'react';
import { Link } from 'react-router-dom';
import { portal } from '../../redux/portal';
import { Page, QueryState, Status, Empty, FormError } from '../../components/UI';
import { date } from '../../services/format';
import toast from 'react-hot-toast';

function Listing({ job }) {
  const [change, result] = portal.useChangeJobMutation();
  const [confirm, setConfirm] = useState(false);
  async function toggle() {
    if (!job.closedAt && !confirm) {
      setConfirm(true);
      return;
    }
    const response = await change({ id: job._id, status: job.closedAt ? 'open' : 'closed' });
    if (response.data) {
      setConfirm(false);
      toast.success(job.closedAt ? 'Listing reopened' : 'Applications closed');
    }
  }
  return (
    <article className="panel pad stack">
      <div className="spread">
        <h2>
          <Link to={'/jobs/' + job._id} state={{ back: '/manage-jobs' }}>
            {job.title}
          </Link>
        </h2>
        <Status value={job.closedAt ? 'Closed' : 'Open'} />
      </div>
      <p>
        {job.location} · {job.type} · Posted {date(job.createdAt)}
      </p>
      {confirm && (
        <p role="status">
          Closing hides this listing from search. Existing applications stay available.
        </p>
      )}
      <div className="spread">
        <Link className="text" to={'/applications?job=' + job._id}>
          {job.applicantCount} applications · {job.pendingCount} to review →
        </Link>
        <div className="row">
          {confirm && (
            <button className="text" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          )}
          <button disabled={result.isLoading} className="btn secondary" onClick={toggle}>
            {job.closedAt ? 'Reopen job' : confirm ? 'Confirm close' : 'Close job'}
          </button>
        </div>
      </div>
      <FormError error={result.error} />
    </article>
  );
}
export default function Manage() {
  const query = portal.usePostingsQuery();
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState('');
  const rows = query.data?.filter(
    (job) =>
      job.title.toLowerCase().includes(term.toLowerCase()) &&
      (!filter || Boolean(job.closedAt) === (filter === 'closed')),
  );
  return (
    <Page
      title="Listings"
      subtitle="Close applications when you have enough candidates. Reopen any time."
    >
      <div className="row toolbar">
        <input
          type="search"
          aria-label="Filter by title"
          placeholder="Filter by title"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <select aria-label="Listing status" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All listings</option>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
        </select>
      </div>
      <QueryState query={query}>
        <div className="stack">
          {rows?.length ? (
            rows.map((job) => <Listing key={job._id} job={job} />)
          ) : query.data?.length ? (
            <Empty title="No listings match" detail="Try another title or status." />
          ) : (
            <Empty title="No listings yet" to="/post-job" label="Post a job" />
          )}
        </div>
      </QueryState>
    </Page>
  );
}
