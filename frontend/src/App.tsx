import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider } from './contexts/AuthContext';
import { captureUTM } from './lib/utm';

// 앱 로드 시 UTM 캡처 (last-touch, 7일 유지)
captureUTM();
import LangSync from './components/LangSync';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import AppShell from './components/App/AppShell';
import AdminLayout from './components/Admin/AdminLayout';
import LandingPage from './pages/LandingPage';
import AnalyzePage from './pages/AnalyzePage';
import JobStatusPage from './pages/JobStatusPage';
import ReportPage from './pages/ReportPage';
import DashboardPage from './pages/DashboardPage';
import ContactPage from './pages/ContactPage';
import LoginPage from './pages/LoginPage';
import GuideReportPage from './pages/GuideReportPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminPipelinePage from './pages/admin/AdminPipelinePage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminContentPage from './pages/admin/AdminContentPage';
import AdminInquiriesPage from './pages/admin/AdminInquiriesPage';
import AdminAnalyticsPage from './pages/admin/AdminAnalyticsPage';
import ComparePage from './pages/ComparePage';
import RadarPage from './pages/RadarPage';
import OnboardingPage from './pages/OnboardingPage';
import CheckoutPage from './pages/CheckoutPage';
import CheckoutSuccessPage from './pages/CheckoutSuccessPage';
import PricingPage from './pages/PricingPage';
import WelcomeFreeTrialPage from './pages/WelcomeFreeTrialPage';
import UpdatesPage from './pages/UpdatesPage';
import ApiDocsPage from './pages/ApiDocsPage';
import ToastContainer from './components/Toast';

function LandingRoutes() {
  return (
    <>
      <Route index element={<Layout><LandingPage /></Layout>} />
      <Route path="contact" element={<Layout><ContactPage /></Layout>} />
      <Route path="pricing" element={<Layout><PricingPage /></Layout>} />
      <Route path="api-docs" element={<Layout><ApiDocsPage /></Layout>} />
      <Route path="checkout" element={<CheckoutPage />} />
      <Route path="checkout/success" element={<ProtectedRoute><Layout><CheckoutSuccessPage /></Layout></ProtectedRoute>} />
      <Route path="welcome-free-trial" element={<WelcomeFreeTrialPage />} />
      <Route path="login" element={<LoginPage />} />
      <Route path="app" element={<ProtectedRoute><AppShell><AnalyzePage /></AppShell></ProtectedRoute>} />
      <Route path="app/analyze" element={<Navigate to="/app" replace />} />
      <Route path="app/radar" element={<ProtectedRoute><AppShell><RadarPage /></AppShell></ProtectedRoute>} />
      <Route path="app/jobs/:id" element={<ProtectedRoute><AppShell><JobStatusPage /></AppShell></ProtectedRoute>} />
      <Route path="app/results/:id" element={<ProtectedRoute><AppShell><ReportPage /></AppShell></ProtectedRoute>} />
      <Route path="app/compare/:compareJobId" element={<ProtectedRoute><AppShell><ComparePage /></AppShell></ProtectedRoute>} />
      <Route path="app/guide/:resultId" element={<ProtectedRoute><AppShell><GuideReportPage /></AppShell></ProtectedRoute>} />
      {/* Redirects: 통합된 페이지로 */}
      <Route path="app/library" element={<Navigate to="/app" replace />} />
      <Route path="app/compare" element={<Navigate to="/app" replace />} />
      <Route path="app/guide" element={<Navigate to="/app" replace />} />
      <Route path="app/insights" element={<Navigate to="/app" replace />} />
      <Route path="app/insight" element={<Navigate to="/app" replace />} />
      <Route path="app/hack" element={<Navigate to="/app" replace />} />
      <Route path="app/contact" element={<ProtectedRoute><AppShell><ContactPage /></AppShell></ProtectedRoute>} />
      <Route path="app/updates" element={<ProtectedRoute><AppShell><UpdatesPage /></AppShell></ProtectedRoute>} />
      <Route path="dashboard" element={<ProtectedRoute><AppShell><DashboardPage /></AppShell></ProtectedRoute>} />
      {/* Admin routes */}
      <Route path="ctrl-8k3x7" element={<ProtectedRoute><AdminLayout><AdminDashboardPage /></AdminLayout></ProtectedRoute>} />
      <Route path="ctrl-8k3x7/pipeline" element={<ProtectedRoute><AdminLayout><AdminPipelinePage /></AdminLayout></ProtectedRoute>} />
      <Route path="ctrl-8k3x7/users" element={<ProtectedRoute><AdminLayout><AdminUsersPage /></AdminLayout></ProtectedRoute>} />
      <Route path="ctrl-8k3x7/content" element={<ProtectedRoute><AdminLayout><AdminContentPage /></AdminLayout></ProtectedRoute>} />
      <Route path="ctrl-8k3x7/inquiries" element={<ProtectedRoute><AdminLayout><AdminInquiriesPage /></AdminLayout></ProtectedRoute>} />
      <Route path="ctrl-8k3x7/analytics" element={<ProtectedRoute><AdminLayout><AdminAnalyticsPage /></AdminLayout></ProtectedRoute>} />
      {/* Onboarding */}
      <Route path="onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />
      {/* Legacy redirects */}
      <Route path="analyze" element={<Navigate to="/app/analyze" replace />} />
      <Route path="jobs/:id" element={<Navigate to="/app/jobs/:id" replace />} />
      <Route path="results/:id" element={<Navigate to="/app/results/:id" replace />} />
    </>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <BrowserRouter>
        <AuthProvider>
          <ToastContainer />
          <Routes>
            <Route element={<LangSync />}>
              {LandingRoutes()}
            </Route>
            <Route path=":lang" element={<LangSync />}>
              {LandingRoutes()}
            </Route>
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </HelmetProvider>
  );
}
