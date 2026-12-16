import { useMutation } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import type { Address, ApiSuccess, User } from '../../lib/types';
import { useAuthStore } from '../auth/authStore';

export function AccountPage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const pushToast = useToastStore((s) => s.push);

  const [name, setName] = useState(user?.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [newAddress, setNewAddress] = useState({
    fullName: user?.name ?? '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    isDefault: true,
  });

  const profileMutation = useMutation({
    mutationFn: async () => {
      const res = await api.patch<ApiSuccess<{ user: User }>>('/users/me', {
        name,
      });
      return res.data.data.user;
    },
    onSuccess: (updated) => {
      setUser(updated);
      pushToast('Profile updated', 'success');
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const passwordMutation = useMutation({
    mutationFn: async () => {
      await api.patch('/users/me/password', { currentPassword, newPassword });
    },
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      pushToast('Password changed', 'success');
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const addAddressMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<ApiSuccess<{ addresses: Address[] }>>(
        '/users/me/addresses',
        {
          fullName: newAddress.fullName,
          phone: newAddress.phone,
          line1: newAddress.line1,
          ...(newAddress.line2.trim() ? { line2: newAddress.line2.trim() } : {}),
          city: newAddress.city,
          state: newAddress.state,
          postalCode: newAddress.postalCode,
          country: newAddress.country,
          isDefault: newAddress.isDefault,
        }
      );
      return res.data.data.addresses;
    },
    onSuccess: (addresses) => {
      if (user) setUser({ ...user, addresses });
      setIsAddressModalOpen(false);
      setNewAddress({
        fullName: user?.name ?? '',
        phone: '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        postalCode: '',
        country: 'India',
        isDefault: false,
      });
      pushToast('Shipping address added', 'success');
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const setDefaultAddressMutation = useMutation({
    mutationFn: async (addressId: string) => {
      const res = await api.patch<ApiSuccess<{ addresses: Address[] }>>(
        `/users/me/addresses/${addressId}`,
        { isDefault: true }
      );
      return res.data.data.addresses;
    },
    onSuccess: (addresses) => {
      if (user) setUser({ ...user, addresses });
      pushToast('Default address updated', 'success');
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const deleteAddressMutation = useMutation({
    mutationFn: async (addressId: string) => {
      const res = await api.delete<ApiSuccess<{ addresses: Address[] }>>(
        `/users/me/addresses/${addressId}`
      );
      return res.data.data.addresses;
    },
    onSuccess: (addresses) => {
      if (user) setUser({ ...user, addresses });
      pushToast('Address removed', 'info');
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const addressCount = user?.addresses.length ?? 0;

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-6">
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            profileMutation.mutate();
          }}
          className="space-y-4 rounded-2xl border border-[#BAE7E0] bg-white p-6"
        >
          <h1 className="text-lg font-bold text-[#0F2E2A]">Profile Details</h1>
          <Input
            label="Full Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input label="Email" disabled value={user?.email ?? ''} />
          <button
            type="submit"
            disabled={profileMutation.isPending}
            className="rounded-xl bg-[#BAE7E0] px-5 py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
          >
            Save Profile
          </button>
        </form>

        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            passwordMutation.mutate();
          }}
          className="space-y-4 rounded-2xl border border-[#BAE7E0] bg-white p-6"
        >
          <h2 className="text-lg font-bold text-[#0F2E2A]">Change Password</h2>
          <Input
            label="Current Password"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <Input
            label="New Password"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <button
            type="submit"
            disabled={passwordMutation.isPending}
            className="rounded-xl bg-[#BAE7E0] px-5 py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
          >
            Update Password
          </button>
        </form>
      </div>

      {user?.role !== 'admin' && (
        <div className="rounded-2xl border border-[#BAE7E0] bg-white p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0F2E2A]">
              Saved Addresses ({addressCount}/10)
            </h2>
            <button
              type="button"
              disabled={addressCount >= 10}
              onClick={() => setIsAddressModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#BAE7E0] px-3.5 py-2 text-xs font-semibold text-[#0F2E2A] hover:bg-[#a3ded5] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Address
            </button>
          </div>

          <div className="space-y-3">
            {addressCount === 0 ? (
              <p className="rounded-xl bg-[#E8F6F4] p-4 text-sm text-slate-600">
                No saved addresses yet. Add your first delivery address.
              </p>
            ) : (
              user?.addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="flex items-start justify-between rounded-xl border border-[#BAE7E0] bg-[#E8F6F4]/50 p-4 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#0F2E2A]">
                      {addr.fullName}{' '}
                      {addr.isDefault && (
                        <span className="ml-2 rounded-full bg-[#BAE7E0] px-2 py-0.5 text-xs font-semibold text-[#0F2E2A]">
                          Default
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-600">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state}{' '}
                      {addr.postalCode}
                    </p>
                    <p className="text-xs text-slate-500">{addr.phone}</p>
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDefaultAddressMutation.mutate(addr.id)}
                        className="mt-2 text-xs font-semibold text-[#0F2E2A] underline"
                      >
                        Set as default
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Delete address"
                    onClick={() => deleteAddressMutation.mutate(addr.id)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {user?.role !== 'admin' && (
        <Modal
          open={isAddressModalOpen}
          onClose={() => setIsAddressModalOpen(false)}
          title="Add New Address"
        >
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              addAddressMutation.mutate();
            }}
            className="space-y-3"
          >
            <Input
              label="Full Name"
              required
              minLength={2}
              value={newAddress.fullName}
              onChange={(e) => setNewAddress({ ...newAddress, fullName: e.target.value })}
            />
            <Input
              label="Phone"
              required
              minLength={6}
              value={newAddress.phone}
              onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })}
            />
            <Input
              label="Address Line 1"
              required
              minLength={3}
              value={newAddress.line1}
              onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })}
            />
            <Input
              label="Address Line 2 (Optional)"
              value={newAddress.line2}
              onChange={(e) => setNewAddress({ ...newAddress, line2: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="City"
                required
                minLength={2}
                value={newAddress.city}
                onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
              />
              <Input
                label="State"
                required
                minLength={2}
                value={newAddress.state}
                onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Postal Code"
                required
                minLength={3}
                value={newAddress.postalCode}
                onChange={(e) =>
                  setNewAddress({ ...newAddress, postalCode: e.target.value })
                }
              />
              <Input
                label="Country"
                required
                minLength={2}
                value={newAddress.country}
                onChange={(e) =>
                  setNewAddress({ ...newAddress, country: e.target.value })
                }
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm font-medium text-[#0F2E2A]">
              <input
                type="checkbox"
                checked={newAddress.isDefault}
                onChange={(e) =>
                  setNewAddress({ ...newAddress, isDefault: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Set as default shipping address</span>
            </label>
            <button
              type="submit"
              disabled={addAddressMutation.isPending}
              className="mt-2 w-full rounded-xl bg-[#BAE7E0] py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
            >
              {addAddressMutation.isPending ? 'Saving...' : 'Save Address'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
