import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Skeleton } from '../components/ui/Skeleton';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage';
import { HomePage } from '../features/catalog/HomePage';
import { ProductDetailPage } from '../features/catalog/ProductDetailPage';
import { ProductListPage } from '../features/catalog/ProductListPage';
import { WishlistPage } from '../features/catalog/WishlistPage';
import { CheckoutPage } from '../features/checkout/CheckoutPage';
import { AccountPage } from '../features/orders/AccountPage';
import { OrderDetailPage } from '../features/orders/OrderDetailPage';
import { OrdersPage } from '../features/orders/OrdersPage';
import { refreshAccessToken } from '../lib/api';
import { ErrorBoundary } from './ErrorBoundary';
import { Layout } from './Layout';
import { ProtectedRoute } from './ProtectedRoute';
import { queryClient } from './QueryClient';

// Code-split admin portal so regular shoppers never download admin views
const AdminRoutes = lazy(() => import('../features/admin/AdminRoutes'));

export function App() {
  useEffect(() => {
    void refreshAccessToken();
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/products" element={<ProductListPage />} />
              <Route path="/products/:slug" element={<ProductDetailPage />} />

              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/wishlist" element={<WishlistPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/orders" element={<OrdersPage />} />
                <Route path="/orders/:id" element={<OrderDetailPage />} />
                <Route path="/account" element={<AccountPage />} />
              </Route>

              <Route element={<ProtectedRoute requiredRole="admin" />}>
                <Route
                  path="/admin/*"
                  element={
                    <Suspense
                      fallback={
                        <div className="space-y-4">
                          <Skeleton className="h-10 w-64" />
                          <Skeleton className="h-64 w-full rounded-2xl" />
                        </div>
                      }
                    >
                      <AdminRoutes />
                    </Suspense>
                  }
                />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
