import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MailCheck } from 'lucide-react';
import { portal } from '../../redux/portal';
import { QueryState, FormError, Page } from '../../components/UI';
import toast from 'react-hot-toast';

export default function EmailAlerts() {
  const settings = portal.useEmailQuery();
  const [change, result] = portal.useEmailChangeMutation();
  const [pending, setPending] = useState(false);
  const data = settings.currentData;
  async function update(action, code) {
    const response = await change({ action, code });
    if (!response.data) return;
    setPending(action === 'request');
    toast.success(
      action === 'request'
        ? 'Check your inbox for a six-digit code'
        : action === 'confirm'
          ? 'Daily alerts enabled'
          : 'Email alerts stopped',
    );
  }
  return (
    <section className="panel pad stack email-preferences">
      <QueryState query={settings}>
        <div className="spread">
          <h2 className="row">{data?.enabled ? <MailCheck /> : <Mail />}Daily email alerts</h2>
          <span className="count">{data?.enabled ? 'On' : 'Off'}</span>
        </div>
        <p>
          Receive one daily summary at <strong>{data?.email}</strong> when new jobs match your
          followed searches. Overlapping searches are combined.
        </p>
        {!data?.available && (
          <p role="status">Email delivery is unavailable. In-app alerts still work.</p>
        )}
        {data?.enabled ? (
          <>
            {data.lastSentAt && (
              <small>Last sent {new Date(data.lastSentAt).toLocaleString()}</small>
            )}
            <button className="text" disabled={result.isLoading} onClick={() => update('stop')}>
              Turn off email alerts
            </button>
          </>
        ) : (
          data?.available &&
          (pending ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                update('confirm', e.currentTarget.elements.code.value);
              }}
            >
              <label>
                Verification code
                <input
                  required
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  placeholder="Six digits · valid for 10 minutes"
                />
              </label>
              <div className="spread">
                <button className="btn" disabled={result.isLoading}>
                  Confirm daily alerts
                </button>
                <button
                  type="button"
                  className="text"
                  disabled={result.isLoading}
                  onClick={() => update('request')}
                >
                  Resend code
                </button>
              </div>
            </form>
          ) : (
            <div className="spread">
              <button
                className="btn secondary"
                disabled={result.isLoading}
                onClick={() => update('request')}
              >
                Verify email for alerts
              </button>
              <button className="text" onClick={() => setPending(true)}>
                I have a code
              </button>
            </div>
          ))
        )}
        <FormError error={result.error} />
      </QueryState>
    </section>
  );
}

export function Unsubscribe() {
  const [change, result] = portal.useEmailChangeMutation();
  const token = window.location.hash.slice(1);
  return (
    <Page narrow title="Email preferences">
      <div className="panel pad stack">
        {result.isSuccess ? (
          <p>Email alerts are off for this subscription.</p>
        ) : (
          <>
            <p>Stop daily job emails and keep your in-app searches.</p>
            <button
              className="btn"
              disabled={result.isLoading || !token}
              onClick={() => change({ action: 'unsubscribe', token })}
            >
              Unsubscribe
            </button>
            {!token && <p>Use the full link in your email or manage alerts in your account.</p>}
            <FormError error={result.error} />
          </>
        )}
        <Link className="text" to="/find-jobs">
          Back to jobs
        </Link>
      </div>
    </Page>
  );
}
