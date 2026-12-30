import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, MapPin, SlidersHorizontal, ArrowRight, ArrowUpDown, ChevronLeft } from 'lucide-react';
import { portal } from '../../redux/portal';
import { QueryState, Empty } from '../../components/UI';
import JobCard from './Components/JobCard';
import { types } from '../../services/format';

export default function Board({ user }) {
  const [params, set] = useSearchParams();
  const [show, setShow] = useState(false);
  const values = Object.fromEntries(params);
  const filters = Object.fromEntries(
    ['q', 'location', 'skill', 'type', 'sort', 'days', 'paid', 'after']
      .filter((k) => values[k])
      .map((k) => [k, values[k]]),
  );
  const result = portal.useJobsQuery({ ...filters, limit: 12 });
  const data = result.currentData;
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
  const active = selected.length + Number(!!filters.paid) + Number(!!filters.days);
  return (
    <div className="wrap board">
      <section className="sky">
        <h1>
          Find your <em>next role.</em>
        </h1>
        <p>Search by title, company or skill. Keep track of every application.</p>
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
      </section>
      <div className="board-grid">
        <aside className={'filters ' + (show ? 'open' : '')}>
          <div className="spread">
            <h2>
              <SlidersHorizontal />
              Filters
            </h2>
            <button className="text" disabled={!Object.keys(filters).length} onClick={() => set({})}>
              Clear all
            </button>
          </div>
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
                  onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })}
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
          <QueryState query={result}>
            {data?.items.length ? (
              <div className="stack">
                {data.items.map((job) => (
                  <JobCard key={job._id} job={job} user={user} />
                ))}
              </div>
            ) : Object.keys(filters).length ? (
              <Empty
                title="No matching roles"
                detail="Try a broader location or remove a filter."
                to="/find-jobs"
                label="Show all jobs"
              />
            ) : (
              <Empty
                title="No openings yet"
                detail="New listings will appear here as employers publish them."
                to={
                  user?.role === 'candidate' ? '/profile' : user ? '/post-job' : '/signup?role=recruiter'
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
