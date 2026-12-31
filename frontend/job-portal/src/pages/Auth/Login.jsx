import { Link, Navigate, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { portal } from '../../redux/portal';
import API, { cookieMode } from '../../services/api';
import { sessionChanged } from '../../redux/store';
import { FormError } from '../../components/UI';

export default function Auth({ signup, user }) {
  const { state, search } = useLocation();
  const dispatch = useDispatch();
  const [send, result] = portal.useSignInMutation();
  const [role, setRole] = useState(
    new URLSearchParams(search).get('role') === 'recruiter' ? 'recruiter' : 'candidate',
  );
  const [sessionError, setError] = useState(null);
  const [checking, setChecking] = useState(false);
  const [visible, show] = useState(false);
  if (user)
    return (
      <Navigate
        replace
        to={user.role === 'recruiter' ? '/employer-dashboard' : state?.from || '/find-jobs'}
        state={{ back: state?.back }}
      />
    );
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setError(null);
    const response = await send({ signup, data });
    if (!response.data) return;
    if (!cookieMode) return dispatch(sessionChanged(response.data.token));
    setChecking(true);
    try {
      const { data: account } = await API.get('/auth/me');
      if (account._id !== response.data._id) throw Error();
      dispatch(sessionChanged(account._id));
    } catch {
      setError({
        message:
          'Your session could not be confirmed. Check that cookies are enabled and sign in again.',
      });
    } finally {
      setChecking(false);
    }
  }
  return (
    <div className="wrap auth">
      <form className="panel pad stack" onSubmit={submit}>
        <h1>{signup ? 'Create an account' : 'Welcome back'}</h1>
        {signup && (
          <>
            <fieldset className="choices">
              <legend>I want to</legend>
              {['candidate', 'recruiter'].map((v) => (
                <label key={v}>
                  <input
                    type="radio"
                    name="role"
                    value={v}
                    checked={role === v}
                    onChange={() => setRole(v)}
                  />
                  {v === 'candidate' ? 'Find a job' : 'Hire people'}
                </label>
              ))}
            </fieldset>
            <label>
              Full name
              <input name="name" autoComplete="name" required minLength="2" maxLength="100" />
            </label>
          </>
        )}
        <label>
          Email address
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <div>
          <label htmlFor="password" className="spread">
            Password
            <button type="button" className="text" onClick={() => show(!visible)}>
              {visible ? 'Hide' : 'Show'}
            </button>
          </label>
          <input
            id="password"
            name="password"
            type={visible ? 'text' : 'password'}
            autoComplete={signup ? 'new-password' : 'current-password'}
            minLength={signup ? 8 : 1}
            required
          />
          {signup && <small>At least 8 characters, up to 72 bytes.</small>}
        </div>
        {!signup && (
          <Link className="text" to="/recover">
            Forgot password?
          </Link>
        )}
        <FormError error={sessionError || result.error} />
        <button className="btn" disabled={result.isLoading || checking}>
          {result.isLoading ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
        </button>
        <p>
          {signup ? 'Already registered?' : 'New to WorkFlow?'}{' '}
          <Link className="text" to={signup ? '/login' : '/signup'} state={state}>
            {signup ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </form>
    </div>
  );
}
