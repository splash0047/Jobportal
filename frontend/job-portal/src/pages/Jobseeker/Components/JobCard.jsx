import { Link, useLocation, useNavigate } from 'react-router-dom';
import { publicBoard } from '../../../services/publicBoard';
import { ArrowUpRight, Bookmark, MapPin, BriefcaseBusiness, Banknote, Clock3 } from 'lucide-react';
import toast from 'react-hot-toast';
import { portal } from '../../../redux/portal';
import { TrackButton } from '../CareerTools';
import { company, age, date, levels, drives } from '../../../services/format';
import { Status } from '../../../components/UI';

export function BookmarkButton({ job, user }) {
  const location = useLocation(),
    navigate = useNavigate();
  const query = portal.useSavedQuery(undefined, {
    skip: user?.role !== 'candidate',
    refetchOnMountOrArgChange: false,
  });
  const [toggle, state] = portal.useBookmarkMutation();
  const saved = query.currentData?.some((item) => item._id === job._id) || false;
  if (publicBoard || user?.role === 'recruiter' || (job.closedAt && !saved)) return null;
  const label = saved ? 'Remove from saved jobs' : user ? 'Save job' : 'Sign in to save job';
  async function change() {
    if (!user)
      return navigate('/login', {
        state: { from: '/jobs/' + job._id, back: location.pathname + location.search },
      });
    if (query.isError) return query.refetch();
    try {
      await toggle({ id: job._id, saved }).unwrap();
      toast.success(saved ? 'Removed from saved jobs' : 'Job saved');
    } catch (err) {
      toast.error(err.message);
    }
  }
  return (
    <button
      className={'icon bookmark ' + (saved ? 'selected' : '')}
      aria-pressed={saved}
      title={query.isError ? 'Retry loading saved jobs' : label}
      aria-label={query.isError ? 'Retry loading saved jobs' : label + ' · ' + job.title}
      disabled={state.isLoading || query.isFetching}
      onClick={change}
    >
      <Bookmark fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}

export function Monogram({ name }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
  return (
    <span aria-hidden="true" className={'monogram tint' + ((name.charCodeAt(0) + name.length) % 6)}>
      {initials}
    </span>
  );
}

export function Meta({ job }) {
  return (
    <div className="meta">
      <span>
        <MapPin />
        {job.location}
      </span>
      {job.type !== 'Unspecified' && (
        <span>
          <BriefcaseBusiness />
          {job.type}
        </span>
      )}
      {job.external?.workplace && <span>{job.external.workplace}</span>}
      {job.eligibility && job.eligibility.level !== 'intern' && (
        <span className="tag known">{levels[job.eligibility.level]}</span>
      )}
      {job.criteria
        ?.filter((c) => c.key === 'year')
        .map((c) => (
          <span key={c.key} className="tag known" title={c.evidence}>
            {c.values.join(' / ')} batch
          </span>
        ))}
      {job.drives
        ?.filter(
          (d) =>
            d.tag === 'offcampus' ||
            (d.tag === 'drive' && !job.drives.some((t) => t.tag === 'offcampus')),
        )
        .map((d) => (
          <span key={d.tag} className="tag known" title={d.evidence}>
            {drives[d.tag]}
          </span>
        ))}
      {job.salary && (
        <span>
          <Banknote />
          {job.salary}
        </span>
      )}
    </div>
  );
}

export function ExternalApply({ job, compact = false }) {
  const source = job.external;
  if (
    !source ||
    job.closedAt ||
    Date.parse(source.deadline) <= Date.now() ||
    Date.parse(source.expiresAt) <= Date.now()
  )
    return null;
  return (
    <a
      className={compact ? 'text direct' : 'btn'}
      href={source.applyUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={'Apply at ' + source.company + ' for ' + job.title}
    >
      {compact
        ? 'Apply'
        : source.provider === 'Unstop'
          ? 'Apply on Unstop'
          : source.provider === 'Jooble'
            ? 'View on Jooble'
            : 'Apply at ' + source.company}
      <ArrowUpRight />
    </a>
  );
}

export default function JobCard({ job, user }) {
  const { pathname, search } = useLocation();
  const name = company(job);
  const skills = job.external?.topics || job.skillsRequired || [];
  const known = user?.profile?.skills?.map((s) => s.toLowerCase()) || [];
  return (
    <article className="job panel">
      <Monogram name={name} />
      <div className="job-main">
        <h3>
          <Link state={{ back: pathname + search }} to={'/jobs/' + job._id}>
            {job.title}
          </Link>
        </h3>
        <p>
          {name} {job.external && <span className="provider">via {job.external.provider}</span>}
        </p>
      </div>
      <div className="job-tools">
        {job.closedAt ? (
          <Status value="Closed" />
        ) : (
          <time title={date(job.createdAt)}>
            <Clock3 />
            {job.external && !job.external.publishedAt ? 'Found ' : ''}
            {age(job.createdAt)}
          </time>
        )}
        <BookmarkButton job={job} user={user} />
      </div>
      <div className="job-bottom">
        <Meta job={job} />
        {job.external?.deadline && (
          <span className="tag">Apply by {new Date(job.external.deadline).toLocaleString()}</span>
        )}
        {job.reopenedAt && Date.now() - Date.parse(job.reopenedAt) < 604800000 && (
          <span className="tag known">Reopened {age(job.reopenedAt)}</span>
        )}
        <div className="spread source-actions">
          <div className="chips">
            {skills.slice(0, 5).map((skill, i) => (
              <span
                key={i}
                className={'tag ' + (known.includes(skill.toLowerCase()) ? 'known' : '')}
              >
                {skill}
              </span>
            ))}
            {skills.length > 5 && <span className="tag">+{skills.length - 5}</span>}
          </div>
          {job.external && !job.closedAt && (
            <div className="row track-actions">
              <TrackButton job={job} user={user} />
              <ExternalApply compact job={job} />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
