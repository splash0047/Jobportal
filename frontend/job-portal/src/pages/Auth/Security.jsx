import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { portal } from '../../redux/portal';
import { sessionChanged } from '../../redux/store';
import { Page } from '../../components/UI';

function Code() {
  return (
    <label>
      Eight-digit code
      <input
        name="code"
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]{8}"
        maxLength={8}
        required
      />
    </label>
  );
}
function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not complete your request. Please retry.');
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    notice: error && (
      <p role="alert" className="error">
        {error}
      </p>
    ),
  };
}
export function Recovery() {
  const [sent, setSent] = useState(false);
  const { busy, run, notice } = useAction();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  function send(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      if (sent) {
        await API.post('/account/reset', data);
        dispatch(sessionChanged(null));
        toast.success('Password changed. Sign in again.');
        navigate('/login', { replace: true });
      } else {
        const result = await API.post('/account/forgot', data);
        toast.success(result.data.message);
        setSent(true);
      }
    });
  }
  return (
    <Page narrow title="Reset password">
      <form className="panel pad stack" onSubmit={send}>
        <p>Use the email you registered with. Codes expire in 10 minutes.</p>
        <label>
          Email address
          <input type="email" required name="email" autoComplete="email" readOnly={sent} />
        </label>
        {sent && (
          <>
            <Code />
            <label>
              New password
              <input
                name="password"
                autoComplete="new-password"
                type="password"
                required
                minLength={8}
                maxLength={72}
              />
            </label>
            <p>Use at least eight characters. Resetting signs you out on all devices.</p>
            <button type="button" className="text" onClick={() => setSent(false)}>
              Request a new code
            </button>
          </>
        )}
        {notice}
        <button className="btn" disabled={busy}>
          {sent ? 'Change password' : 'Send reset code'}
        </button>
        <Link to="/login" className="text">
          Back to sign in
        </Link>
      </form>
    </Page>
  );
}
export default function Security({ user }) {
  const { busy, run, notice } = useAction();
  const [pending, setPending] = useState(false);
  const dispatch = useDispatch(),
    navigate = useNavigate();
  const refresh = () => dispatch(portal.util.invalidateTags(['Account']));
  function request() {
    run(async () => {
      await API.post('/account/verify');
      setPending(true);
      toast.success('Check your inbox');
    });
  }
  function confirm(e) {
    e.preventDefault();
    const value = e.currentTarget.elements.code.value;
    run(async () => {
      await API.post('/account/confirm', { code: value });
      refresh();
      toast.success('Email verified');
    });
  }
  function download() {
    run(async () => {
      const { data } = await API.get('/account/export');
      const href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = href;
      link.download = 'workflow.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    });
  }
  function erase(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await API.delete('/account', { data });
      dispatch(sessionChanged(null));
      navigate('/', { replace: true });
      toast.success('Account deleted');
    });
  }
  return (
    <section className="panel pad stack security">
      <h2>Account and privacy</h2>
      {user.moderator && (
        <Link className="text" to="/moderation">
          Moderation and health
        </Link>
      )}
      <p>
        {user.email} · {user.verified ? 'Verified' : 'Unverified'}
      </p>
      {!user.verified &&
        (user.mailAvailable ? (
          <div className="stack">
            <button className="text" disabled={busy} onClick={request}>
              {pending ? 'Resend verification code' : 'Verify my email'}
            </button>
            {pending && (
              <form className="stack" onSubmit={confirm}>
                <Code />
                <button className="btn" disabled={busy}>
                  Confirm email
                </button>
              </form>
            )}
          </div>
        ) : (
          <p>Email verification and password recovery are temporarily unavailable.</p>
        ))}
      <p>
        Download your profile, saved job IDs, searches, applications and sent messages. Save PDFs
        separately.
      </p>
      <button className="text" disabled={busy} onClick={download}>
        Download my data
      </button>
      <details>
        <summary>Delete account</summary>
        <form className="stack" onSubmit={erase}>
          <p>
            This permanently removes your account, applications, conversations, uploaded pages and
            any jobs you posted. This cannot be undone.
          </p>
          <label>
            Current password
            <input type="password" autoComplete="current-password" name="password" required />
          </label>
          <label>
            Type DELETE to confirm
            <input name="confirmation" pattern="DELETE" required autoComplete="off" />
          </label>
          <button className="btn danger-action" disabled={busy}>
            Permanently delete my account
          </button>
        </form>
      </details>
      {notice}
    </section>
  );
}
