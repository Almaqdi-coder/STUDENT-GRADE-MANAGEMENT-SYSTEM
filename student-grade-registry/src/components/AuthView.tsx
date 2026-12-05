import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, Code2 } from 'lucide-react';
import { AuthUser } from '../types';

interface AuthViewProps {
  firstRunRequired: boolean;
  passcodeConfigured: boolean;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onRefreshAuthStatus: () => Promise<void>;
  onInspectJava: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  firstRunRequired,
  passcodeConfigured,
  onAuthenticated,
  onRefreshAuthStatus,
  onInspectJava,
}) => {
  const [claimMode, setClaimMode] = useState(firstRunRequired);
  const [username, setUsername] = useState(passcodeConfigured ? 'admin' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setClaimMode(firstRunRequired);
    if (passcodeConfigured) {
      setUsername((prev) => prev || 'admin');
    }
  }, [firstRunRequired, passcodeConfigured]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (claimMode && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = claimMode ? '/api/auth/claim' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();

      if (res.status === 409 && claimMode) {
        await onRefreshAuthStatus();
        setClaimMode(false);
        setConfirmPassword('');
        setPassword('');
        setUsername((prev) => prev || 'admin');
        setNotice(
          'An administrator account or server passcode is already configured. Please sign in below.'
        );
        return;
      }

      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token, data.user);
    } catch {
      setError('Network error while connecting to authentication service.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-6 lg:p-10">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-8 pb-6 border-b border-slate-200">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Student Grade Registry
        </span>
        <button
          type="button"
          onClick={onInspectJava}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Code2 className="w-4 h-4" />
          <span>Inspect Java Source</span>
        </button>
      </header>

      <main className="max-w-md w-full mx-auto my-12 bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center gap-2.5 text-blue-900 mb-3">
          {claimMode ? (
            <ShieldCheck className="w-5 h-5" />
          ) : (
            <Lock className="w-5 h-5" />
          )}
          <span className="text-xs font-medium tracking-wide text-slate-500">
            {claimMode ? 'First-Run Setup' : 'Protected Registry'}
          </span>
        </div>

        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight mb-2">
          {claimMode ? 'Claim Administrator Account' : 'Sign In to Gradebook'}
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          {claimMode
            ? 'No administrator password is set yet. Create the initial administrator credentials to unlock the registry.'
            : passcodeConfigured
              ? 'Sign in with username "admin" and your configured server passcode, or use a provisioned faculty account.'
              : 'Authenticate with your institutional username and password.'}
        </p>

        {notice && (
          <div
            role="status"
            className="mb-5 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-900"
          >
            {notice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="auth-username"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Username
            </label>
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. admin"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={claimMode ? 'new-password' : 'current-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={claimMode ? 'Minimum 10 chars, mixed case + digit' : 'Enter password'}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
            />
          </div>

          {claimMode && (
            <div>
              <label
                htmlFor="auth-confirm"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Confirm Password
              </label>
              <input
                id="auth-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-blue-900 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {submitting
              ? 'Verifying...'
              : claimMode
                ? 'Create Administrator & Enter'
                : 'Sign In'}
          </button>
        </form>

        {claimMode && (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={async () => {
                setError(null);
                await onRefreshAuthStatus();
                setClaimMode(false);
                setConfirmPassword('');
              }}
              className="text-xs font-medium text-blue-800 hover:underline cursor-pointer"
            >
              Already claimed or configured passcode? Switch to Sign In
            </button>
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-1">
          <p>Protected with scrypt key derivation and in-memory Bearer tokens.</p>
          <p>Repeated failed logins trigger a 5-minute account lockout.</p>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <span>Student Grade Management System · Hardened Java & Web Edition</span>
        <span>Zero-trust validation · Formula-safe CSV exports</span>
      </footer>
    </div>
  );
};
