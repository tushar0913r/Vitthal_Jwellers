import { BarChart3, Box, PackageCheck, Ticket, Users } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';

const navItems = [
  { to: '/admin', label: 'Analytics', icon: BarChart3, end: true },
  { to: '/admin/products', label: 'Products & Stock', icon: Box, end: false },
  { to: '/admin/orders', label: 'Fulfillment', icon: PackageCheck, end: false },
  { to: '/admin/coupons', label: 'Coupons', icon: Ticket, end: false },
  { to: '/admin/users', label: 'Users', icon: Users, end: false },
];

export function AdminLayout() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
          <p className="text-xs text-slate-500">
            Code-split management portal protected by server-side RBAC
          </p>
        </div>
        <nav className="flex flex-wrap gap-2">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-[#BAE7E0] text-[#0F2E2A]'
                    : 'border border-[#BAE7E0] bg-white text-slate-700 hover:bg-[#E8F6F4]'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      <Outlet />
    </div>
  );
}
