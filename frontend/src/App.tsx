import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { arrivedAt, rememberReturnTo } from './lib/returnTo';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';

// Every page is its own chunk: users only download the screens they open.
const Legal = lazy(() => import('./pages/Legal'));
const Login = lazy(() => import('./pages/Login'));
const SignUp = lazy(() => import('./pages/SignUp'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Inbox = lazy(() => import('./pages/Inbox'));
const Categories = lazy(() => import('./pages/Categories'));
const Clients = lazy(() => import('./pages/Clients'));
const Users = lazy(() => import('./pages/Users'));
const Logs = lazy(() => import('./pages/Logs'));
const Security = lazy(() => import('./pages/Security'));
const Settings = lazy(() => import('./pages/Settings'));
const Vaults = lazy(() => import('./pages/Vaults'));

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (isAuthenticated) {
    arrivedAt(location.pathname + location.search);
    return children;
  }
  // Come back here after signing in (e.g. /inbox from a share email).
  rememberReturnTo(location.pathname + location.search);
  return <Navigate to="/login" replace />;
};

const PageFallback = () => (
  <div className="flex min-h-[40vh] items-center justify-center"><Spinner /></div>
);

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 4000,
            className: '!rounded-xl !border !border-white/10 !bg-ink-800 !text-slate-100 !text-sm !shadow-2xl',
            success: { iconTheme: { primary: '#34D399', secondary: '#03140E' } },
            error: { iconTheme: { primary: '#F87171', secondary: '#0B1120' }, duration: 6000 },
          }}
        />
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/legal" element={<Legal />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/admin" element={<AdminPanel />} />
            <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
              <Route index element={<Suspense fallback={<PageFallback />}><Dashboard /></Suspense>} />
              <Route path="inbox" element={<Suspense fallback={<PageFallback />}><Inbox /></Suspense>} />
              <Route path="categories" element={<Suspense fallback={<PageFallback />}><Categories /></Suspense>} />
              <Route path="clients" element={<Suspense fallback={<PageFallback />}><Clients /></Suspense>} />
              <Route path="users" element={<Suspense fallback={<PageFallback />}><Users /></Suspense>} />
              <Route path="logs" element={<Suspense fallback={<PageFallback />}><Logs /></Suspense>} />
              <Route path="security" element={<Suspense fallback={<PageFallback />}><Security /></Suspense>} />
              <Route path="settings" element={<Suspense fallback={<PageFallback />}><Settings /></Suspense>} />
              <Route path="vaults" element={<Suspense fallback={<PageFallback />}><Vaults /></Suspense>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
