import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { DashboardPage } from './pages/DashboardPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { BedSearchPage } from './pages/BedSearchPage';
import { ResidentsPage } from './pages/ResidentsPage';
import { AllocationsPage } from './pages/AllocationsPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { QrMaintenancePage } from './pages/QrMaintenancePage';
import { BillingPage } from './pages/BillingPage';
import { AiInsightsPage } from './pages/AiInsightsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { UserRole } from './types';

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  roles?: UserRole[];
}> = ({ children, roles }) => {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading HavenStaff...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route
              path="properties"
              element={
                <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                  <PropertiesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="search-beds"
              element={
                <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                  <BedSearchPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="residents"
              element={
                <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                  <ResidentsPage />
                </ProtectedRoute>
              }
            />
            <Route path="allocations" element={<AllocationsPage />} />
            <Route path="maintenance" element={<MaintenancePage />} />
            <Route path="maintenance/qr/:qrToken" element={<QrMaintenancePage />} />
            <Route path="billing" element={<BillingPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route
              path="ai-insights"
              element={
                <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                  <AiInsightsPage />
                </ProtectedRoute>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
