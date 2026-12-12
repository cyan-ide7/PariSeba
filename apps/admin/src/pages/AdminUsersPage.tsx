import {
  AdminSubRole,
  AdminUserSummary,
  ApiClientError,
  CreateAdminUserBodySchema,
  ParisevaApiClient,
} from '@pariseva/shared';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ALL_ADMIN_ROLES, formatRoleLabel } from '../navigation';

interface AdminUsersPageProps {
  currentUserId: string;
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
}

const PAGE_LIMIT = 20;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
}

export function AdminUsersPage({ currentUserId, runAuthenticated }: AdminUsersPageProps) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<AdminSubRole[]>(['operations']);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const fetchUsers = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await runAuthenticated((client) =>
          client.listAdminUsers(targetPage, PAGE_LIMIT),
        );
        setUsers(res.items);
        setTotal(res.total);
      } catch (err) {
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Failed to load admin users.',
        );
      } finally {
        setLoading(false);
      }
    },
    [runAuthenticated],
  );

  useEffect(() => {
    void fetchUsers(page);
  }, [fetchUsers, page]);

  const toggleRole = (role: AdminSubRole) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role],
    );
  };

  const handleCreateAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const parsed = CreateAdminUserBodySchema.safeParse({
      email,
      password,
      roles: selectedRoles,
    });

    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path[0];
      if (field === 'email') {
        setFormError('Enter a valid email address.');
      } else if (field === 'password') {
        setFormError('Password must be 8 to 128 characters.');
      } else if (field === 'roles') {
        setFormError('Select at least one admin role.');
      } else {
        setFormError(issue?.message ?? 'Invalid admin user details.');
      }
      return;
    }

    setCreating(true);
    try {
      const res = await runAuthenticated((client) => client.createAdminUser(parsed.data));
      setEmail('');
      setPassword('');
      setSelectedRoles(['operations']);
      setSuccessMessage(`Created admin user ${res.user.email}.`);
      if (page !== 1) {
        setPage(1);
      } else {
        await fetchUsers(1);
      }
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to create admin user.',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (user: AdminUserSummary) => {
    setLoadError(null);
    setSuccessMessage(null);
    setUpdatingUserId(user.id);
    const nextStatus = user.status === 'active' ? 'suspended' : 'active';

    try {
      const res = await runAuthenticated((client) =>
        client.updateAdminUser(user.id, { status: nextStatus }),
      );
      setUsers((prev) => prev.map((item) => (item.id === user.id ? res.user : item)));
      setSuccessMessage(
        `${res.user.email} is now ${res.user.status === 'active' ? 'active' : 'suspended'}.`,
      );
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to update user status.',
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className="page-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Create Admin User</h2>
            <p className="muted">Provision an administrator account with specific sub-roles.</p>
          </div>
        </div>

        {formError && (
          <div className="alert error" role="alert">
            {formError}
          </div>
        )}
        {successMessage && (
          <div className="alert success" role="status">
            {successMessage}
          </div>
        )}

        <form className="create-admin-form" onSubmit={(e) => void handleCreateAdmin(e)} noValidate>
          <div className="form-row">
            <div className="field">
              <label htmlFor="new-admin-email">Email</label>
              <input
                id="new-admin-email"
                type="email"
                placeholder="operator@pariseva.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={creating}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="new-admin-password">Temporary Password</label>
              <input
                id="new-admin-password"
                type="password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={creating}
                required
              />
            </div>
          </div>

          <fieldset className="roles-fieldset">
            <legend>Admin Roles</legend>
            <div className="checkbox-grid">
              {ALL_ADMIN_ROLES.map((role) => (
                <label key={role} className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={selectedRoles.includes(role)}
                    onChange={() => toggleRole(role)}
                    disabled={creating}
                  />
                  <span>{formatRoleLabel(role)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={creating}>
              {creating ? 'Creating...' : 'Create Admin'}
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Admin Directory</h2>
            <p className="muted">
              {total} {total === 1 ? 'admin account' : 'admin accounts'}
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => void fetchUsers(page)}
            disabled={loading}
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {loadError && (
          <div className="alert error" role="alert">
            {loadError}
          </div>
        )}

        {loading && users.length === 0 ? (
          <p className="muted">Loading admin users...</p>
        ) : users.length === 0 ? (
          <p className="muted">No admin users found.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Roles</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isSelf = user.id === currentUserId;
                  const isUpdating = updatingUserId === user.id;
                  return (
                    <tr key={user.id}>
                      <td>
                        <div className="user-email-cell">
                          <span>{user.email}</span>
                          {isSelf && <span className="self-tag">You</span>}
                        </div>
                      </td>
                      <td>
                        <div className="badge-row">
                          {user.roles.map((role) => (
                            <span key={role} className={`role-badge role-${role}`}>
                              {formatRoleLabel(role)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span className={`status-pill ${user.status}`}>{user.status}</span>
                      </td>
                      <td className="nowrap muted">{formatDateTime(user.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className={
                            user.status === 'active'
                              ? 'btn-danger-outline btn-sm'
                              : 'btn-secondary btn-sm'
                          }
                          disabled={isUpdating || isSelf}
                          title={
                            isSelf ? 'You cannot suspend your own signed-in account' : undefined
                          }
                          onClick={() => void handleToggleStatus(user)}
                        >
                          {isUpdating
                            ? 'Updating...'
                            : user.status === 'active'
                              ? 'Suspend'
                              : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="pagination">
          <span className="muted">
            Page {page} of {totalPages}
          </span>
          <div className="pagination-controls">
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
