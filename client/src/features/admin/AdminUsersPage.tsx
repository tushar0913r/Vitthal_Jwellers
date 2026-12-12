import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ApiSuccess, User } from '../../lib/types';

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ users: User[] }>>('/admin/users');
      return res.data.data.users;
    },
  });

  const toggleSuspendMutation = useMutation({
    mutationFn: async (vars: { id: string; isSuspended: boolean }) => {
      await api.patch(`/admin/users/${vars.id}/suspend`, {
        isSuspended: !vars.isSuspended,
      });
    },
    onSuccess: async () => {
      pushToast('User account updated', 'success');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="p-4">Name</th>
            <th className="p-4">Email</th>
            <th className="p-4">Role</th>
            <th className="p-4">Status</th>
            <th className="p-4 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {usersQuery.data?.map((user) => (
            <tr key={user.id}>
              <td className="p-4 font-semibold text-slate-900">{user.name}</td>
              <td className="p-4 text-slate-600">{user.email}</td>
              <td className="p-4 uppercase text-xs font-semibold">{user.role}</td>
              <td className="p-4">
                {user.isSuspended ? (
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                    Suspended
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    Active
                  </span>
                )}
              </td>
              <td className="p-4 text-right">
                {user.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() =>
                      toggleSuspendMutation.mutate({
                        id: user.id,
                        isSuspended: user.isSuspended,
                      })
                    }
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {user.isSuspended ? 'Unsuspend' : 'Suspend'}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
