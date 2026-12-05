import React, { useState } from 'react';
import { AuditEntry, ManagedUser, Role } from '../types';

interface AuditAccessViewProps {
  mode: 'audit' | 'access';
  auditEntries: AuditEntry[];
  users: ManagedUser[];
  currentUserRole: Role;
  onCreateUser: (payload: {
    username: string;
    password: string;
    role: Role;
  }) => Promise<string | null>;
}

export const AuditAccessView: React.FC<AuditAccessViewProps> = ({
  mode,
  auditEntries,
  users,
  currentUserRole,
  onCreateUser,
}) => {
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<Role>('INSTRUCTOR');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);
    const err = await onCreateUser({
      username: newUsername,
      password: newPassword,
      role: newRole,
    });
    setSubmitting(false);
    if (err) {
      setFormError(err);
    } else {
      setFormSuccess(`Provisioned account '${newUsername.toLowerCase()}' (${newRole}).`);
      setNewUsername('');
      setNewPassword('');
    }
  };

  if (mode === 'audit') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Security & Grade Mutation Audit Log
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Append-only activity stream with newline sanitization to prevent log forging.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Timestamp (UTC)</th>
                <th className="py-3 px-5">Actor</th>
                <th className="py-3 px-5">Role</th>
                <th className="py-3 px-5">Action</th>
                <th className="py-3 px-5">Outcome</th>
                <th className="py-3 px-5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {auditEntries.map((entry) => {
                const outcomeClass =
                  entry.outcome === 'SUCCESS'
                    ? 'text-emerald-700'
                    : entry.outcome === 'DENIED' || entry.outcome === 'LOCKED'
                      ? 'text-red-700'
                      : 'text-amber-700';
                return (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-5 font-mono text-slate-500 whitespace-nowrap">
                      {entry.timestamp.replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="py-2.5 px-5 font-medium text-slate-900">{entry.actor}</td>
                    <td className="py-2.5 px-5 text-slate-600">{entry.role}</td>
                    <td className="py-2.5 px-5 font-mono text-slate-800">{entry.action}</td>
                    <td className={`py-2.5 px-5 font-medium ${outcomeClass}`}>{entry.outcome}</td>
                    <td className="py-2.5 px-5 text-slate-600">{entry.details}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Provision Faculty or Viewer Account
        </h2>
        <p className="text-sm text-slate-500 mt-1 mb-5">
          Only administrators can create new accounts. Passwords require 10+ characters with uppercase, lowercase, and numeric characters.
        </p>

        {currentUserRole !== 'ADMIN' ? (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3.5">
            Your current role ({currentUserRole}) is restricted from provisioning accounts.
          </p>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            {formError && (
              <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {formError}
              </div>
            )}
            {formSuccess && (
              <div className="p-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                {formSuccess}
              </div>
            )}
            <div>
              <label htmlFor="new-user" className="block text-sm font-medium text-slate-700 mb-1">
                Username
              </label>
              <input
                id="new-user"
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="e.g. prof.hana"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="new-pass" className="block text-sm font-medium text-slate-700 mb-1">
                Temporary Password
              </label>
              <input
                id="new-pass"
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 10 chars, A-Z, a-z, 0-9"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="new-role" className="block text-sm font-medium text-slate-700 mb-1">
                Role
              </label>
              <select
                id="new-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as Role)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="INSTRUCTOR">INSTRUCTOR (Read & Write Grades)</option>
                <option value="VIEWER">VIEWER (Read-Only Gradebook & Export)</option>
                <option value="ADMIN">ADMIN (Full Access + User Management)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-blue-900 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'Provisioning...' : 'Create Account'}
            </button>
          </form>
        )}
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h3 className="font-display text-lg font-bold text-slate-900">
            Registered Accounts
          </h3>
          <p className="text-sm text-slate-500 mt-0.5">
            Stored with unique 16-byte random salts and scrypt hashes (hashes never exposed).
          </p>
        </div>
        {users.length === 0 ? (
          <div className="p-8 text-sm text-slate-500">
            No additional accounts provisioned yet.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Username</th>
                <th className="py-3 px-5">Role</th>
                <th className="py-3 px-5">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {users.map((u) => (
                <tr key={u.username}>
                  <td className="py-3 px-5 font-medium text-slate-900">{u.username}</td>
                  <td className="py-3 px-5 font-mono text-xs text-slate-700">{u.role}</td>
                  <td className="py-3 px-5 font-mono text-xs text-slate-500">
                    {u.createdAt.slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
