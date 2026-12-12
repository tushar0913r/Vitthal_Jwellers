import { Route, Routes } from 'react-router-dom';
import { AdminAnalyticsPage } from './AdminAnalyticsPage';
import { AdminCouponsPage } from './AdminCouponsPage';
import { AdminLayout } from './AdminLayout';
import { AdminOrdersPage } from './AdminOrdersPage';
import { AdminProductsPage } from './AdminProductsPage';
import { AdminUsersPage } from './AdminUsersPage';

export default function AdminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<AdminAnalyticsPage />} />
        <Route path="products" element={<AdminProductsPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="coupons" element={<AdminCouponsPage />} />
        <Route path="users" element={<AdminUsersPage />} />
      </Route>
    </Routes>
  );
}
