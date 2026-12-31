import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  MapPin,
  SlidersHorizontal,
  ArrowRight,
  ArrowUpDown,
  ChevronLeft,
} from 'lucide-react';
import { portal } from '../../redux/portal';
import { QueryState, Empty } from '../../components/UI';
import JobCard from './Components/JobCard';
import { publicBoard } from '../../services/publicBoard';
import Orbit from '../../components/Orbit';
import { Follow } from './CareerTools';
import { types, levels, drives, timing } from '../../services/format';

export default function Board({ user }) {
  const [params, set] = useSearchParams();
  const [show, setShow] = useState(false);
  const values = Object.fromEntries(params);
  const filters = Object.fromEntries(
    [
      'q',
      'location',
      'skill',
      'type',
      'sort',
      'days',
      'paid',
      'source',
      'level',
      'time',
      'drive',
      'batch',
      'full',
      'after',
    ]
      .filter((k) => values[k])
      .map((k) => [k, values[k]]),
  );
  const result = portal.useJobsQuery(
    { ...filters, limit: 12 },
    { pollingInterval: 300000, skipPollingIfUnfocused: true },
  );
  const data = result.currentData;
  const { refetch } = result;
  useEffect(() => {
    if (!data?.refreshing) return;
    const timer = setTimeout(refetch, 3000);
    return () => clearTimeout(timer);
  }, [data?.refreshing, refetch, result.fulfilledTimeStamp]);
  const selected = filters.type?.split(',') || [];
  const trail = params.getAll('prev').filter((s) => /^\d{13}_[a-f0-9]{24}$/.test(s));
  function update(changes) {
    const next = { ...filters, after: null, ...changes };
    set(Object.fromEntries(Object.entries(next).filter(([, v]) => v)));
  }
  function changePage(forward) {
    const next = new URLSearchParams(params);
    next.delete('prev');
    if (forward) {
      if (filters.after) trail.push(filters.after);
      next.set('after', data.next);
    } else if (trail.length) next.set('after', trail.pop());
    else next.delete('after');
    trail.forEach((cursor) => next.append('prev', cursor));
    set(next);
  }
  const search = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    update({ q: form.get('q').trim(), location: form.get('location').trim() });
  };
  const active =
    selected.length +
    Number(!!filters.paid) +
    Number(!!filters.days) +
    Number(!!filters.source) +
    Number(!!filters.level) +
    ['time', 'drive', 'batch', 'full'].filter((k) => filters[k]).length;
  return (
    <div className="wrap board">
      <section className="sky">
        <Orbit data={data} />
        <h1>
          Find your next
          <br />
          <em>opportunity.</em>
        </h1>
        <p>Find jobs in India, follow searches and track applications.</p>
        <form
          role="search"
          className="search"
          onSubmit={search}
          key={JSON.stringify([filters.q, filters.location])}
        >
          <label>
            <Search />
            <input
              aria-label="Job title, company or skill"
              name="q"
              type="search"
              placeholder="Title, company or skill"
              maxLength={200}
              defaultValue={filters.q}
            />
          </label>
          <label>
            <MapPin />
            <input
              aria-label="Location"
              name="location"
              type="search"
              placeholder="City or remote"
              maxLength={200}
              defaultValue={filters.location}
            />
          </label>
          <button className="btn">
            Search jobs <ArrowRight />
          </button>
        </form>
        <div className="quick">
          {Object.entries(levels).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={filters.level === key}
              onClick={() => update({ level: filters.level === key ? '' : key })}
            >
              {label}
            </button>
          ))}
          {['drive', 'offcampus'].map((tag) => (
            <button
              key={tag}
              aria-pressed={filters.drive === tag}
              onClick={() => update({ drive: filters.drive === tag ? '' : tag })}
            >
              {drives[tag]}
            </button>
          ))}
          <button
            aria-pressed={filters.batch === '2027'}
            onClick={() => update({ batch: filters.batch === '2027' ? '' : '2027' })}
          >
            2027 batch
          </button>
        </div>
      </section>
      <div className="board-grid">
        <aside className={'filters ' + (show ? 'open' : '')}>
          <div className="spread">
            <h2>
              <SlidersHorizontal />
              Filters
            </h2>
            <button
              className="text"
              disabled={!Object.keys(filters).length}
              onClick={() => set({})}
            >
              Clear all
            </button>
          </div>
          {!publicBoard && (
            <fieldset>
              <legend>Search options</legend>
              <label>
                <input
                  type="checkbox"
                  checked={!!filters.full}
                  onChange={(e) => update({ full: e.target.checked ? '1' : '' })}
                />
                Include descriptions
              </label>
              <select
                aria-label="Opening timeline"
                value={filters.time || ''}
                onChange={(e) => update({ time: e.target.value })}
              >
                <option value="">Any discovery time</option>
                {Object.entries(timing).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </fieldset>
          )}
          <fieldset>
            <legend>Student opportunities</legend>
            <select
              aria-label="Opportunity type"
              value={filters.drive || ''}
              onChange={(e) => update({ drive: e.target.value })}
            >
              <option value="">Any opportunity</option>
              {Object.entries(drives).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Graduation batch"
              value={filters.batch || ''}
              onChange={(e) => update({ batch: e.target.value })}
            >
              <option value="">Any graduation year</option>
              {[2025, 2026, 2027, 2028, 2029, 2030].map((year) => (
                <option value={year} key={year}>
                  {year} batch
                </option>
              ))}
            </select>
            <small>Batch filters only include explicitly named years.</small>
          </fieldset>
          <fieldset>
            <legend>Early career</legend>
            <select
              aria-label="Early career"
              value={filters.level || ''}
              onChange={(e) => update({ level: e.target.value })}
            >
              <option value="">All experience levels</option>
              {Object.entries(levels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <small>Based on the posting. Check the full requirements before applying.</small>
          </fieldset>
          <fieldset>
            <legend>Source</legend>
            <select
              aria-label="Job source"
              value={filters.source || ''}
              onChange={(e) => update({ source: e.target.value })}
            >
              <option value="">All sources</option>
              {(publicBoard
                ? ['Greenhouse', 'Lever', 'Ashby', 'Amazon', 'Unstop']
                : data?.providers || [
                    'WorkFlow',
                    'Greenhouse',
                    'Lever',
                    'Ashby',
                    'Amazon',
                    'Unstop',
                  ]
              ).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </fieldset>
          <fieldset>
            <legend>Job type</legend>
            {types.map((type) => (
              <label key={type}>
                <input
                  type="checkbox"
                  checked={selected.includes(type)}
                  onChange={(e) =>
                    update({
                      type: (e.target.checked
                        ? [...selected, type]
                        : selected.filter((t) => t !== type)
                      ).join(','),
                    })
                  }
                />
                {type}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Date posted</legend>
            {[
              ['', 'Any time'],
              ['1', 'Last 24 hours'],
              ['7', 'Past week'],
              ['30', 'Past month'],
            ].map(([days, text]) => (
              <label key={days}>
                <input
                  type="radio"
                  name="posted"
                  checked={(filters.days || '') === days}
                  onChange={() => update({ days })}
                />
                {text}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Compensation</legend>
            <label>
              <input
                type="checkbox"
                checked={!!filters.paid}
                onChange={(e) => update({ paid: e.target.checked ? '1' : '' })}
              />
              Salary listed
            </label>
          </fieldset>
        </aside>
        <section aria-label="Job listings">
          <div className="spread results-head">
            <h2>Open roles {data && <span className="count">{data.total}</span>}</h2>
            {!filters.full && <Follow user={user} filters={filters} />}
            <div className="row">
              <button
                className="mobile icon"
                aria-label="Filters"
                aria-expanded={show}
                onClick={() => setShow(!show)}
              >
                <SlidersHorizontal />
                {active || ''}
              </button>
              <label className="sort">
                <ArrowUpDown />
                <select
                  aria-label="Sort jobs"
                  value={filters.sort || 'newest'}
                  onChange={(e) =>
                    update({ sort: e.target.value === 'newest' ? '' : e.target.value })
                  }
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </label>
            </div>
          </div>
          {['q', 'location', 'skill'].some((k) => filters[k]) && (
            <div className="row chips">
              {['q', 'location', 'skill']
                .filter((k) => filters[k])
                .map((k) => (
                  <button
                    className="tag"
                    key={k}
                    aria-label={'Remove ' + filters[k]}
                    onClick={() => update({ [k]: '' })}
                  >
                    {filters[k]} ×
                  </button>
                ))}
            </div>
          )}
          {filters.full && (
            <small>
              Indexed search covers titles, keywords and posting excerpts. Turn this off to follow a
              search.
            </small>
          )}
          {(filters.time || filters.drive || filters.batch) && (
            <div className="row chips">
              {['time', 'drive', 'batch']
                .filter((k) => filters[k])
                .map((k) => (
                  <button key={k} className="tag" onClick={() => update({ [k]: '' })}>
                    {k === 'time'
                      ? timing[filters[k]]
                      : k === 'drive'
                        ? drives[filters[k]]
                        : filters[k] + ' batch'}{' '}
                    ×
                  </button>
                ))}
            </div>
          )}
          {data?.delayed?.length > 0 && (
            <p className="feed-note" role="status">
              Refresh delayed for {data.delayed.length} employers. Showing openings checked within
              the last hour.
            </p>
          )}
          {data?.unavailable?.length > 0 && (
            <p role="status" className="feed-note">
              Some listings are temporarily unavailable from{' '}
              {data.unavailable.length > 4
                ? data.unavailable.length + ' employers'
                : data.unavailable.join(', ')}
              .
            </p>
          )}
          <QueryState query={result}>
            {data?.items.length ? (
              <div className="stack">
                {data.items.map((job) => (
                  <JobCard key={job._id} job={job} user={user} />
                ))}
              </div>
            ) : data?.refreshing ? (
              <p role="status">Checking company career sites for openings…</p>
            ) : data?.unavailable?.length ? (
              <Empty
                title="No results available"
                detail="Some career sites could not be reached. Try again shortly."
              />
            ) : Object.keys(filters).length ? (
              <Empty
                title="No matching roles"
                detail={
                  filters.drive === 'offcampus'
                    ? 'No matching posting explicitly mentions off-campus hiring. Follow this search for new drives.'
                    : filters.batch
                      ? 'Only jobs that explicitly list this graduation batch are shown. Remove the batch filter to see jobs with no year stated.'
                      : 'Try a broader location or remove a filter.'
                }
                to="/find-jobs"
                label="Show all jobs"
              />
            ) : publicBoard ? (
              <Empty
                title="No openings right now"
                detail="Check again later for updates from company career sites."
              />
            ) : (
              <Empty
                title="No openings yet"
                detail="New listings will appear here as employers publish them."
                to={
                  user?.role === 'candidate'
                    ? '/profile'
                    : user
                      ? '/post-job'
                      : '/signup?role=recruiter'
                }
                label={user?.role === 'candidate' ? 'Prepare your profile' : 'Post a job'}
              />
            )}
            {(filters.after || data?.next) && (
              <div className="spread pager">
                <button
                  disabled={!filters.after}
                  className="btn secondary"
                  onClick={() => changePage(false)}
                >
                  <ChevronLeft />
                  Previous
                </button>
                <Link to="/find-jobs">Back to first page</Link>
                <button disabled={!data?.next} className="btn" onClick={() => changePage(true)}>
                  Next
                  <ArrowRight />
                </button>
              </div>
            )}
          </QueryState>
        </section>
      </div>
    </div>
  );
}
