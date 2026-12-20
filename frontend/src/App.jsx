import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { ThemeProvider } from '@/lib/ThemeContext';
import { LanguageProvider } from '@/lib/LanguageContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import FloatingAIWidget from '@/components/FloatingAIWidget';
import ProtectedRoute from '@/components/ProtectedRoute';
import { LegacyAdminRedirect, LegacyWalletRedirect, LegacyConsoleRedirect } from '@/components/LegacyRouteRedirect';
import { ADMIN_PATH, WALLET_PATH } from '@/config/routes';

// Auth pages
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';

// Layouts
import MainLayout from '@/components/layout/MainLayout';
import DashboardLayout from '@/components/layout/DashboardLayout';
import AdminLayout from '@/components/layout/AdminLayout';

// Public pages
import Home from '@/pages/Home';
import PublicInformation from '@/pages/PublicInformation';
import SearchResults from '@/pages/SearchResults';
import GigDetail from '@/pages/GigDetail';
import CategoryPage from '@/pages/CategoryPage';
import SellerPublicProfile from '@/pages/SellerPublicProfile';
import BecomeSeller from '@/pages/BecomeSeller';
import Checkout from '@/pages/Checkout';

// Dashboard pages
import Dashboard from '@/pages/Dashboard';
import Orders from '@/pages/Orders';
import OrderDetail from '@/pages/OrderDetail';
import Messages from '@/pages/Messages';
import Favorites from '@/pages/Favorites';
import WalletPage from '@/pages/WalletPage';
import Notifications from '@/pages/Notifications';
import SettingsPage from '@/pages/SettingsPage';

// Seller pages
import SellerDashboard from '@/pages/seller/SellerDashboard';
import SellerGigs from '@/pages/seller/SellerGigs';
import CreateGig from '@/pages/seller/CreateGig';
import SellerOrders from '@/pages/seller/SellerOrders';
import SellerEarnings from '@/pages/seller/SellerEarnings';

// Admin pages
import AdminDashboard from '@/pages/admin/AdminDashboard';
import AdminUsers from '@/pages/admin/AdminUsers';
import AdminGigs from '@/pages/admin/AdminGigs';
import AdminOrders from '@/pages/admin/AdminOrders';
import AdminFinance from '@/pages/admin/AdminFinance';
import AdminWithdrawals from '@/pages/admin/AdminWithdrawals';
import AdminDisputes from '@/pages/admin/AdminDisputes';
import AdminReviews from '@/pages/admin/AdminReviews';
import AdminSettings from '@/pages/admin/AdminSettings';
import AdminMessages from '@/pages/admin/AdminMessages';
import AdminUserDetail from '@/pages/admin/AdminUserDetail';
import AdminCategories from '@/pages/admin/AdminCategories';
import AdminTransactions from '@/pages/admin/AdminTransactions';
import AdminSourceCode from '@/pages/admin/AdminSourceCode';
import AdminGuardian from '@/pages/admin/AdminGuardian';
import AdminOperations from '@/pages/admin/AdminOperations';
import AdminAICommandCentre from '@/pages/admin/AdminAICommandCentre';
import AIHub from '@/pages/AIHub';
import AIWebsiteStudio, { PublicAIWebsite } from '@/pages/AIWebsiteStudio';
import {VerificationPage,AIWorkbench,StoreBuilder,MarketingHub,PublicPerson,PublicShop} from '@/pages/PlatformTools';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-gray-200 border-t-primary rounded-full animate-spin"></div>
          <p className="text-sm text-gray-500">Loading...</p>
        </div>
      </div>
    );
  }

  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      navigateToLogin();
      return null;
    }
  }

  return (
    <Routes>
      {/* Legacy URL redirects — hide guessable paths */}
      <Route path="/admin" element={<LegacyAdminRedirect />} />
      <Route path="/admin/*" element={<LegacyAdminRedirect />} />
      <Route path="/console" element={<LegacyConsoleRedirect />} />
      <Route path="/console/*" element={<LegacyConsoleRedirect />} />
      <Route path="/wallet" element={<LegacyWalletRedirect />} />

      {/* Auth routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Public pages with Navbar/Footer */}
      <Route element={<MainLayout />}>
        <Route path="/" element={<Home />} />
        {['privacy','cookies','help','contact','trust-safety','pricing','about','how-it-works','terms'].map(path=><Route key={path} path={'/'+path} element={<PublicInformation/>}/>)}
        <Route path="/people/:id" element={<PublicPerson />} />
        <Route path="/shops/:slug" element={<PublicShop />} />
        <Route path="/sites/:slug" element={<PublicAIWebsite />} />
        <Route path="/search" element={<SearchResults />} />
        <Route path="/gig/:id" element={<GigDetail />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/categories/:slug" element={<CategoryPage />} />
        <Route path="/seller-profile/:id" element={<SellerPublicProfile />} />
        <Route path="/become-seller" element={<BecomeSeller />} />
      </Route>

      {/* Protected dashboard pages */}
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/verification" element={<VerificationPage />} />
          <Route path="/assistant" element={<AIHub />} />
          <Route path="/seller/website" element={<AIWebsiteStudio />} />
          <Route path="/seller/storefront-classic" element={<StoreBuilder />} />
          <Route path="/seller/marketing" element={<MarketingHub />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/orders/:id" element={<OrderDetail />} />
          <Route path="/inbox" element={<Messages />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path={WALLET_PATH} element={<WalletPage />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/settings" element={<SettingsPage />} />

          {/* Seller routes */}
          <Route path="/seller" element={<SellerDashboard />} />
          <Route path="/seller/gigs" element={<SellerGigs />} />
          <Route path="/seller/gigs/new" element={<CreateGig />} />
          <Route path="/seller/gigs/:id/edit" element={<CreateGig />} />
          <Route path="/seller/orders" element={<SellerOrders />} />
          <Route path="/seller/orders/:id" element={<SellerOrders />} />
          <Route path="/seller/earnings" element={<SellerEarnings />} />
          <Route path="/seller/reviews" element={<Notifications />} />
          <Route path="/seller/analytics" element={<SellerDashboard />} />
          <Route path="/seller/profile" element={<SettingsPage />} />
        </Route>

        {/* Admin routes */}
        <Route element={<AdminLayout />}>
          <Route path={ADMIN_PATH} element={<AdminOperations />} />
          <Route path={`${ADMIN_PATH}/operations`} element={<AdminOperations />} />
          <Route path={`${ADMIN_PATH}/users`} element={<AdminUsers />} />
          <Route path={`${ADMIN_PATH}/gigs`} element={<AdminGigs />} />
          <Route path={`${ADMIN_PATH}/orders`} element={<AdminOrders />} />
          <Route path={`${ADMIN_PATH}/finance`} element={<AdminFinance />} />
          <Route path={`${ADMIN_PATH}/withdrawals`} element={<AdminWithdrawals />} />
          <Route path={`${ADMIN_PATH}/disputes`} element={<AdminDisputes />} />
          <Route path={`${ADMIN_PATH}/reviews`} element={<AdminReviews />} />
          <Route path={`${ADMIN_PATH}/settings`} element={<AdminSettings />} />
          <Route path={`${ADMIN_PATH}/messages`} element={<AdminMessages />} />
          <Route path={`${ADMIN_PATH}/users/:id`} element={<AdminUserDetail />} />
          <Route path={`${ADMIN_PATH}/categories`} element={<AdminCategories />} />
          <Route path={`${ADMIN_PATH}/transactions`} element={<AdminTransactions />} />
          <Route path={`${ADMIN_PATH}/source-code`} element={<AdminSourceCode />} />
          <Route path={`${ADMIN_PATH}/guardian`} element={<AdminGuardian />} />
          <Route path={`${ADMIN_PATH}/ai`} element={<AdminAICommandCentre />} />
        </Route>
      </Route>

      <Route path="/messages" element={<Navigate to="/inbox" replace />} />

      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <QueryClientProvider client={queryClientInstance}>
            <Router>
              <ScrollToTop />
              <AuthenticatedApp />
              <FloatingAIWidget />
            </Router>
            <Toaster />
          </QueryClientProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  )
}

export default App