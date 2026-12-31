import { useState } from 'react';
import { Link } from 'react-router-dom';
import { portal } from '../../redux/portal';
import { company } from '../../services/format';
import { FormError, QueryState } from '../../components/UI';

const steps = {
  research: 'Research the company',
  project: 'Prepare a project example',
  technical: 'Practise a role-specific problem',
  behavior: 'Rehearse a behavioural answer',
  questions: 'Prepare questions for the team',
};
function questions(job) {
  const skills = job.external?.topics || job.skillsRequired || [];
  const coding = /engineer|developer|software|programmer/i.test(job.title);
  return [
    'Why ' + company(job) + '? Connect one of its products to the work of a ' + job.title + '.',
    'Walk through a project relevant to ' +
      job.title +
      '. What did you own and how did you measure the outcome?',
    ...skills
      .slice(0, 3)
      .map(
        (s) =>
          'Describe a situation where ' +
          s +
          ' was an option. How would you test whether it was the right choice?',
      ),
    coding
      ? 'Given a stream of duplicate job IDs, return the first unique ID. Explain your data structure, time and space complexity and edge cases.'
      : 'Which metric would tell you the team is meeting its goals? When might it be misleading?',
    'Describe a conflict with a teammate. Explain the situation, your actions and the result.',
    'What would you ask about the first 90 days at ' + company(job) + '?',
  ];
}
export default function Practice({ job }) {
  const [open, setOpen] = useState(false);
  const query = portal.usePracticeQuery(job._id, { skip: !open });
  const [save, result] = portal.useSetPracticeMutation();
  const [index, setIndex] = useState(0),
    [answer, setAnswer] = useState('');
  const prompts = questions(job),
    done = query.currentData?.completed || [];
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  return (
    <details className="workspace" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Interview practice</summary>
      {open && (
        <div className="stack">
          <p>
            Practise for {company(job)}. These prompts are based on the listing and are not reported
            interview questions.
          </p>
          <Link className="text" to={'/find-jobs?q=' + encodeURIComponent(company(job))}>
            Explore employer openings
          </Link>
          <QueryState query={query}>
            <strong>{done.length} of 5 steps complete</strong>
            {Object.entries(steps).map(([key, label]) => (
              <label className="row" key={key}>
                <input
                  type="checkbox"
                  disabled={result.isLoading || query.isFetching}
                  checked={done.includes(key)}
                  onChange={(e) =>
                    save({
                      id: job._id,
                      completed: e.target.checked ? [...done, key] : done.filter((s) => s !== key),
                    })
                  }
                />
                {label}
              </label>
            ))}
            <FormError error={result.error} />
          </QueryState>
          <hr />
          <small>
            Mock interview · {index + 1} of {prompts.length}
          </small>
          <strong>{prompts[index]}</strong>
          <label>
            Your practice answer
            <textarea
              rows="5"
              maxLength={3000}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
          </label>
          <small>{words} words · Answers stay on this page and clear with each question.</small>
          {words > 0 && (
            <p>
              {words < 25
                ? 'Add a concrete example and your individual contribution.'
                : /\d|result|outcome|improved/i.test(answer)
                  ? 'Check that the outcome is specific and you can explain the trade-off.'
                  : 'What changed as a result? Include a measurement if you have one.'}
            </p>
          )}
          <button
            className="btn secondary"
            onClick={() => {
              setAnswer('');
              setIndex((index + 1) % prompts.length);
            }}
          >
            {index === prompts.length - 1 ? 'Start again' : 'Next question'}
          </button>
        </div>
      )}
    </details>
  );
}
