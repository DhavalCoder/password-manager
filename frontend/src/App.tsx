import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import Landing from './pages/Landing';
import Legal from './pages/Legal';
import Login from './pages/Login';
import SignUp from './pages/SignUp';
import ForgotPassword from './pages/ForgotPassword';
import AdminPanel from './pages/AdminPanel';
import Dashboard from './pages/Dashboard';
import Inbox from './pages/Inbox';
import Categories from './pages/Categories';
import Clients from './pages/Clients';
import Users from './pages/Users';
import Logs from './pages/Logs';
import Security from './pages/Security';
import Settings from './pages/Settings';
import Vaults from './pages/Vaults';

import { AnimatedBackground } from './components/AnimatedBackground';

import { Toaster } from 'react-hot-toast';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? children : <Navigate to="/welcome" replace />;
};

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AnimatedBackground />
        <Toaster 
          position="bottom-right" 
          toastOptions={{
            style: { background: '#111', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' },
            success: { iconTheme: { primary: '#10b981', secondary: '#000' } },
            error: { iconTheme: { primary: '#ef4444', secondary: '#000' } }
          }} 
        />
        <Routes>
          <Route path="/welcome" element={<Landing />} />
          <Route path="/legal" element={<Legal />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/admin" element={<AdminPanel />} />
          <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="categories" element={<Categories />} />
            <Route path="categories/:name" element={<Dashboard />} />
            <Route path="clients" element={<Clients />} />
            <Route path="clients/:id" element={<Dashboard />} />
            <Route path="users" element={<Users />} />
            <Route path="logs" element={<Logs />} />
            <Route path="security" element={<Security />} />
            <Route path="settings" element={<Settings />} />
            <Route path="vaults" element={<Vaults />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
