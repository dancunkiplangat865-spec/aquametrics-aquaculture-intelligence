import React, { useEffect, useState } from 'react';
import { ArrowLeft, Database, Eye, EyeOff, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AuthSessionUser, SupabaseConfigStatus } from '../types/aquametrics';
import { loginWithSupabase, signupWithSupabase } from '../services/api';
import { AquaMetricsLogo } from './ui/Primitives';

export function AuthScreen({
  supabaseConfigured,
  configStatus,
  checkingConfig = false,
  onRetryConfigCheck,
  initialNotice = '',
  initialError = '',
  onAuthenticated,
  onEnterDemoExplorer,
  onBackHome,
}: {
  supabaseConfigured: boolean;
  configStatus?: SupabaseConfigStatus | null;
  checkingConfig?: boolean;
  onRetryConfigCheck?: () => void;
  initialNotice?: string;
  initialError?: string;
  onAuthenticated: (user: AuthSessionUser) => void;
  onEnterDemoExplorer: () => void;
  onBackHome: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState(initialNotice);

  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  useEffect(() => {
    if (initialNotice) setNotice(initialNotice);
  }, [initialNotice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanEmail = email.trim();
    const cleanName = fullName.trim();

    if (mode === 'signup' && cleanName.length < 2) {
      setError('Please enter your full name (minimum 2 characters).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await loginWithSupabase(cleanEmail, password);
        if (res.user) {
          setNotice(`Signed in as ${res.user.fullName} (${res.user.email}). Loading dashboard...`);
          onAuthenticated(res.user);
        } else {
          setError('Sign-in completed without a verified user session.');
        }
      } else {
        const res = await signupWithSupabase(cleanEmail, password, cleanName);
        if (res.requiresEmailConfirmation) {
          setNotice(
            res.message ??
              'Account created in Supabase Auth. Check your email inbox to confirm your address before signing in.',
          );
          setPassword('');
        } else if (res.user) {
          setNotice(res.message ?? `Account created and signed in as ${res.user.fullName}.`);
          onAuthenticated(res.user);
        } else {
          setNotice(res.message ?? 'Registration submitted. Please verify your email and sign in.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F8F8] flex flex-col">
      <header className="px-6 py-4 bg-white border-b border-[#DCE5E5] flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-[#435B66] hover:text-[#102A36]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to homepage
        </button>
        <AquaMetricsLogo compact />
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-[440px] bg-white border border-[#DCE5E5] rounded-lg p-7">
          <div className="flex items-center gap-2 text-[#164E56] mb-2">
            <Lock className="w-4 h-4" />
            <span className="text-[12px] font-medium">Protected Analytics Workspace</span>
          </div>
          <h1 className="font-display text-[22px] font-semibold text-[#102A36]">
            {mode === 'login' ? 'Sign in to AquaMetrics' : 'Create researcher account'}
          </h1>
          <p className="text-[13px] text-[#5B727D] mt-1 leading-relaxed">
            Authenticate against your existing Supabase Auth configuration with Row Level Security
            preserved on every query.
          </p>

          {configStatus?.checkFailed ? (
            <div className="mt-4 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-[12.5px] text-[#991B1B] leading-relaxed">
              <strong className="font-semibold flex items-center gap-1.5 mb-1">
                <Database className="w-3.5 h-3.5 shrink-0" />
                Unable to verify server authentication status
              </strong>
              <p>
                {configStatus.checkError ||
                  'The AquaMetrics server API did not return a valid JSON response. Your Supabase secrets were not marked missing.'}
              </p>
              {onRetryConfigCheck && (
                <button
                  type="button"
                  disabled={checkingConfig}
                  onClick={onRetryConfigCheck}
                  className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-medium text-[#991B1B] bg-white border border-[#FECACA] hover:bg-[#FEE2E2] rounded disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${checkingConfig ? 'animate-spin' : ''}`} />
                  Retry server check
                </button>
              )}
            </div>
          ) : configStatus !== null && configStatus !== undefined && !supabaseConfigured ? (
            <div className="mt-4 p-3.5 bg-[#FFFBEB] border border-[#F59E0B]/40 rounded-md text-[12.5px] text-[#92400E] leading-relaxed">
              <strong className="font-semibold flex items-center gap-1.5 mb-1">
                <Database className="w-3.5 h-3.5 shrink-0" />
                Supabase credentials not yet available in server runtime
              </strong>
              Verify that <code className="font-mono text-[11.5px]">SUPABASE_URL</code> and{' '}
              <code className="font-mono text-[11.5px]">SUPABASE_ANON_KEY</code> are set in AI
              Studio Secrets and restart the preview server.
              {onRetryConfigCheck && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    disabled={checkingConfig}
                    onClick={onRetryConfigCheck}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-medium text-[#92400E] bg-white border border-[#F59E0B]/40 hover:bg-[#FEF3C7] rounded disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${checkingConfig ? 'animate-spin' : ''}`} />
                    Re-check secrets
                  </button>
                </div>
              )}
            </div>
          ) : null}

          <div className="mt-5 flex p-1 bg-[#F5F8F8] border border-[#E6EEEE] rounded-md">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
              className={`flex-1 py-1.5 text-[12.5px] font-medium rounded transition-colors ${
                mode === 'login' ? 'bg-white text-[#102A36] border border-[#DCE5E5]' : 'text-[#5B727D]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
                setNotice('');
              }}
              className={`flex-1 py-1.5 text-[12.5px] font-medium rounded transition-colors ${
                mode === 'signup' ? 'bg-white text-[#102A36] border border-[#DCE5E5]' : 'text-[#5B727D]'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-full-name" className="block text-[12.5px] font-medium text-[#102A36] mb-1">
                  Full name
                </label>
                <input
                  id="auth-full-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-[13.5px] border border-[#DCE5E5] rounded-md focus:outline-none focus:border-[#248A78]"
                  placeholder="Enter your full name"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-[12.5px] font-medium text-[#102A36] mb-1">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-[13.5px] border border-[#DCE5E5] rounded-md focus:outline-none focus:border-[#248A78]"
                placeholder="you@organization.org"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-[12.5px] font-medium text-[#102A36] mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 text-[13.5px] border border-[#DCE5E5] rounded-md focus:outline-none focus:border-[#248A78]"
                  placeholder="Minimum 6 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#647B86] hover:text-[#102A36]"
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[12.5px] text-[#991B1B] leading-relaxed"
              >
                {error}
              </div>
            )}
            {notice && (
              <div
                role="status"
                className="p-3 rounded-md bg-[#EDF7F5] border border-[#248A78]/40 text-[12.5px] text-[#102A36] leading-relaxed"
              >
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-[13.5px] font-medium text-white bg-[#102A36] hover:bg-[#164E56] rounded-md transition-colors disabled:opacity-60"
            >
              {loading
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                  ? 'Sign In with Supabase'
                  : 'Create Account'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E6EEEE]">
            <p className="text-[12px] text-[#5B727D] mb-3 leading-relaxed">
              Evaluating the platform interface before connecting Supabase? Launch the read-only
              demonstration workspace using explicitly watermarked synthetic data (no admin account
              created).
            </p>
            <button
              type="button"
              onClick={onEnterDemoExplorer}
              className="w-full py-2.5 text-[13px] font-medium text-[#164E56] bg-[#EDF7F5] border border-[#248A78]/35 hover:bg-[#DEF2EE] rounded-md transition-colors"
            >
              Explore Synthetic Demo Workbook
            </button>
          </div>

          <div className="mt-4 flex items-center gap-1.5 text-[11.5px] text-[#647B86]">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#248A78]" />
            <span>Access tokens stay in memory; refresh uses an HttpOnly cookie so you stay signed in.</span>
          </div>
        </div>
      </main>
    </div>
  );
}
