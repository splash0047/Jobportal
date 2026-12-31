import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { publicBoard } from './services/publicBoard';
import { Toaster } from 'react-hot-toast';
import { lazy, Suspense, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { portal } from './redux/portal';
import Header from './components/Header';
import { QueryState } from './components/UI';
import Board from './pages/Jobseeker/JobSeekerDashboard';

const Operations = lazy(() => import('./pages/Community').then((m) => ({ default: m.Operations })));
const Insights = lazy(() => import('./pages/Jobseeker/Insights'));
const Alerts = lazy(() =>
  import('./pages/Jobseeker/CareerTools').then((m) => ({ default: m.Alerts })),
);
const Unsubscribe = lazy(() =>
  import('./pages/Jobseeker/EmailAlerts').then((m) => ({ default: m.Unsubscribe })),
);
const Recovery = lazy(() => import('./pages/Auth/Security').then((m) => ({ default: m.Recovery })));
const Auth = lazy(() => import('./pages/Auth/Login'));
const Details = lazy(() => import('./pages/Jobseeker/Jobdetails'));
const Saved = lazy(() => import('./pages/Jobseeker/SavedJobs'));
const Tracker = lazy(() => import('./pages/Jobseeker/MyApplications'));
const Profile = lazy(() => import('./pages/Jobseeker/UserProfile'));
const Dashboard = lazy(() => import('./pages/Employer/EmployerDashboard'));
const Manage = lazy(() => import('./pages/Employer/ManageJob'));
const Review = lazy(() => import('./pages/Employer/ApplicationsViewer'));
const Post = lazy(() => import('./pages/Employer/JobPostingForm'));
const Company = lazy(() => import('./pages/Employer/EmployerProfilePage'));

function Guard({ role, user }) {
  const location = useLocation();
  if (!user)
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  return user.role === role ? <Outlet /> : <Navigate to="/" replace />;
}

function Portal() {
  const token = useSelector((s) => s.token);
  const me = portal.useMeQuery(undefined, { skip: !token });
  const user = token ? me.currentData : null;
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <Header user={user} />
      <main id="content">
        {token && !user ? (
          <QueryState query={me} />
        ) : (
          <Suspense
            fallback={
              <p className="notice" role="status">
                Loading…
              </p>
            }
          >
            <Routes>
              {user?.moderator && <Route path="/moderation" element={<Operations />} />}
              {!publicBoard && <Route path="/recover" element={<Recovery />} />}
              {!publicBoard && <Route path="/unsubscribe" element={<Unsubscribe />} />}
              {['/', '/find-jobs'].map((path) => (
                <Route key={path} path={path} element={<Board user={user} />} />
              ))}
              <Route path="/jobs/:jobId" element={<Details user={user} />} />
              {!publicBoard &&
                ['/login', '/signup'].map((path) => (
                  <Route
                    path={path}
                    key={path}
                    element={<Auth key={path} signup={path === '/signup'} user={user} />}
                  />
                ))}
              <Route element={publicBoard ? <Outlet /> : <Guard role="candidate" user={user} />}>
                <Route path="/alerts" element={<Alerts />} />
                <Route path="/my-applications" element={<Tracker user={user} />} />
              </Route>
              <Route element={<Guard role="candidate" user={user} />}>
                <Route path="/insights" element={<Insights user={user} />} />
                <Route path="/saved-jobs" element={<Saved user={user} />} />

                <Route path="/profile" element={<Profile user={user} />} />
              </Route>
              <Route element={<Guard role="recruiter" user={user} />}>
                <Route path="/employer-dashboard" element={<Dashboard user={user} />} />
                <Route path="/manage-jobs" element={<Manage />} />
                <Route path="/post-job" element={<Post user={user} />} />
                <Route path="/applications" element={<Review user={user} />} />
                <Route path="/company-profile" element={<Company user={user} />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        )}
      </main>
      <Toaster position="bottom-center" toastOptions={{ style: { pointerEvents: 'none' } }} />
    </>
  );
}
export default function App() {
  return (
    <BrowserRouter>
      <Portal />
    </BrowserRouter>
  );
}
