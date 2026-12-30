import { portal } from '../../redux/portal';
import { Page, QueryState, Empty } from '../../components/UI';
import JobCard from './Components/JobCard';

export default function SavedJobs({ user }) {
  const saved = portal.useSavedQuery();
  return (
    <Page title="Saved jobs" subtitle="Closed jobs stay here until you remove them.">
      <QueryState query={saved}>
        <div className="stack">
          {saved.data?.length ? (
            saved.data.map((job) => <JobCard key={job._id} job={job} user={user} />)
          ) : (
            <Empty
              title="Nothing saved yet"
              detail="Use the bookmark on a listing to save it here."
              label="Browse jobs"
              to="/find-jobs"
            />
          )}
        </div>
      </QueryState>
    </Page>
  );
}
