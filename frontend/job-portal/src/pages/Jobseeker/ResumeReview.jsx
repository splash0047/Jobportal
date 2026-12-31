import { useState } from 'react';
import { portal } from '../../redux/portal';
import { review } from '../../services/review.mjs';
import { openResume } from '../../services/resume';
import { QueryState, FormError } from '../../components/UI';

export function Versions() {
  const query = portal.useVersionsQuery();
  const [activate, result] = portal.useActivateMutation();
  return (
    <section className="panel pad stack security">
      <h2>Résumé versions</h2>
      <p>
        Keep your three latest uploads and any version used in a WorkFlow application. Changes apply
        to future submissions. Your profile skills stay unchanged.
      </p>
      <QueryState query={query}>
        {query.currentData?.map((v) => (
          <div key={v._id} className="spread">
            <div>
              <button className="text" onClick={() => openResume('/resume/versions/' + v._id)}>
                {v.label || 'Résumé'} · {new Date(v.createdAt).toLocaleString()}
              </button>
              <p>
                {v.applications} applications · {v.shortlisted} currently shortlisted
              </p>
            </div>
            {v.current ? (
              <span className="tag known">Current</span>
            ) : (
              <button
                className="btn secondary"
                disabled={result.isLoading}
                onClick={() => activate(v._id)}
              >
                Use version
              </button>
            )}
          </div>
        ))}
        <FormError error={result.error} />
      </QueryState>
    </section>
  );
}
export function ResumeReview({ job }) {
  const [report, setReport] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function inspect(e) {
    const file = e.target.files[0];
    setReport(null);
    setError('');
    if (!file) return;
    setBusy(true);
    try {
      const { resumePages } = await import('../../services/resumePages');
      const text = await resumePages(file, true);
      setReport(review(text, job));
    } catch {
      setError('Choose an unlocked PDF up to 5 MB and five pages.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="workspace panel pad">
      <summary>Compare a résumé with this role</summary>
      <div className="stack">
        <p>
          Choose your original PDF. This check runs on your device without uploading or replacing a
          file.
        </p>
        <label>
          PDF for comparison
          <input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={inspect} />
        </label>
        {busy && <p role="status">Reading PDF…</p>}
        {error && <p role="alert">{error}</p>}
        {report && (
          <div className="stack" aria-live="polite">
            <strong>
              {report.score == null
                ? 'No skill terms available'
                : report.score + '% of listed skills found in this PDF'}
            </strong>
            <p>
              Text matching can miss synonyms and optional skills. This is not a hiring prediction.
            </p>
            {report.known.length > 0 && <p>Found · {report.known.join(', ')}</p>}
            {report.missing.length > 0 && <p>Not found · {report.missing.join(', ')}</p>}
            {report.keywords.length > 0 && (
              <p>Other recurring terms · {report.keywords.join(', ')}</p>
            )}
            {report.line && (
              <>
                <strong>Most similar résumé passage</strong>
                <p>“{report.line}”</p>
                <p>
                  Connect this example to {job.title} by showing what you owned and what changed.
                </p>
              </>
            )}
            <strong>Readability and ATS checks</strong>
            {report.notes.length === 0 ? (
              <p>
                Contact, section and impact signals found. Verify formatting in the employer
                preview.
              </p>
            ) : (
              report.notes.map((n) => <p key={n}>{n}</p>)
            )}
            <small>Only include skills and results you can demonstrate.</small>
          </div>
        )}
      </div>
    </details>
  );
}
