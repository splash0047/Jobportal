import { portal } from '../redux/portal';
import { publicBoard } from '../services/publicBoard';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Moon, Sun, LogOut, Menu, X, ArrowUpRight } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { useLayoutEffect, useEffect, useState } from 'react';
import API from '../services/api';
import toast from 'react-hot-toast';
import { sessionChanged } from '../redux/store';

export default function Header({ user }) {
  const dispatch = useDispatch(),
    navigate = useNavigate(),
    location = useLocation();
  const [menu, setMenu] = useState(false);
  const [dark, setDark] = useState(() => localStorage.theme !== 'light');
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  useEffect(() => {
    setMenu(false);
  }, [location]);
  async function logout() {
    try {
      await API.post('/auth/logout').catch((error) => {
        if (error.response?.status !== 401) throw error;
      });
      dispatch(sessionChanged(null));
      navigate('/', { replace: true });
    } catch {
      toast.error('Could not sign out. Check your connection and retry.');
    }
  }
  const hiring = user?.role === 'recruiter';
  const alerts = portal.useAlertsQuery(undefined, {
    skip: !publicBoard && user?.role !== 'candidate',
    pollingInterval: 300000,
    skipPollingIfUnfocused: true,
  });
  const unread = alerts.data?.filter((a) => a.count > 0).length;
  const links = publicBoard
    ? [
        ['/find-jobs', 'Find jobs'],
        ['/alerts', 'Alerts'],
        ['/my-applications', 'Applications'],
      ]
    : hiring
      ? [
          ['/employer-dashboard', 'Overview'],
          ['/manage-jobs', 'Listings'],
          ['/applications', 'Applicants'],
          ['/company-profile', 'Company'],
        ]
      : [
          ['/find-jobs', 'Find jobs'],
          ...(user ? [['/insights', 'My progress']] : []),
          ['/saved-jobs', 'Saved jobs'],
          ['/alerts', 'Alerts'],
          ['/my-applications', 'Applications'],
        ];
  return (
    <header
      onKeyDown={(e) => {
        if (e.key === 'Escape') setMenu(false);
      }}
    >
      <div className="wrap bar">
        <Link className="brand" to={hiring ? '/employer-dashboard' : '/'}>
          <img src="/favicon.svg" width="36" height="36" alt="" />
          WorkFlow
        </Link>
        <nav id="navigation" className={menu ? 'expanded' : ''}>
          {links.map(([path, label]) => (
            <NavLink
              key={path}
              to={path}
              className={({ isActive }) =>
                isActive ||
                (path === '/find-jobs' &&
                  ['/', '/jobs'].includes('/' + location.pathname.split('/')[1]))
                  ? 'current'
                  : ''
              }
            >
              {label}
              {path === '/alerts' && !!unread && (
                <span className="count" aria-label={unread + ' searches with new matches'}>
                  {unread}
                </span>
              )}
            </NavLink>
          ))}
          {!publicBoard && !user && (
            <Link to="/signup?role=recruiter">
              For employers <ArrowUpRight size={15} />
            </Link>
          )}
          {hiring && <Link to="/find-jobs">Job board</Link>}
        </nav>
        <div className="actions">
          <button
            className="icon theme"
            aria-label={dark ? 'Light theme' : 'Dark theme'}
            onClick={() => {
              localStorage.theme = dark ? 'light' : 'dark';
              setDark(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {publicBoard ? (
            <span className="preview-label">India · Careers</span>
          ) : user ? (
            <>
              {hiring ? (
                <Link className="btn" to="/post-job">
                  Post a job
                </Link>
              ) : (
                <Link to="/profile" className="avatar" aria-label="My profile">
                  {user.name[0]}
                </Link>
              )}
              <button
                className="icon"
                title="Sign out on all devices"
                aria-label="Sign out"
                onClick={logout}
              >
                <LogOut />
              </button>
            </>
          ) : (
            <>
              <Link className="login" to="/login">
                Sign in
              </Link>
              <Link className="btn ink join" to="/signup">
                Sign up
              </Link>
            </>
          )}
          <button
            className="icon mobile"
            aria-label="Menu"
            aria-controls="navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
