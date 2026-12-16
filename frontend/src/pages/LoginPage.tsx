import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  Sparkles,
  UserCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../api/client';
import { PublicShell } from '../components/PublicShell';

type LoginRoleTab = 'RESIDENT' | 'MANAGER' | 'ADMIN';

const ROLE_INFO: Record<
  LoginRoleTab,
  {
    label: string;
    description: string;
    placeholderEmail: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  RESIDENT: {
    label: 'Resident',
    description: 'View your assigned room, handover checklist, rent statements, and raise repair tickets.',
    placeholderEmail: 'resident@company.com',
    icon: UserCheck
  },
  MANAGER: {
    label: 'Manager',
    description: 'Manage buildings, assign/transfer beds, resolve maintenance, and run AI planning.',
    placeholderEmail: 'manager@company.com',
    icon: Briefcase
  },
  ADMIN: {
    label: 'Admin',
    description: 'Full system administration across properties, staff users, billing, and policies.',
    placeholderEmail: 'admin@company.com',
    icon: ShieldCheck
  }
};

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState<LoginRoleTab>('RESIDENT');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activeInfo = ROLE_INFO[selectedRole];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid credentials'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicShell>
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Hero Showcase */}
        <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-brand-200 text-xs font-semibold backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5 text-brand-300" /> AI-Powered Staff Housing Platform
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
            Smart Staff Housing,{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-300 to-indigo-300">
              Built for Operations.
            </span>
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-xl mx-auto lg:mx-0">
            Manage buildings, rooms, and beds with automated gender &amp; maintenance rules,
            prorated monthly statements, QR repair tickets, and 3-month AI occupancy forecasting.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
            {[
              { icon: Building2, text: 'Building → Floor → Room → Bed tracking' },
              { icon: CheckCircle2, text: 'Zero double-booking & policy enforcement' },
              { icon: QrCode, text: 'QR room badges for instant repair tickets' },
              { icon: Sparkles, text: 'AI bed matching & natural-language search' }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.text}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200"
                >
                  <Icon className="w-4 h-4 text-brand-400 shrink-0" />
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Login Card */}
        <div className="lg:col-span-6">
          <div className="max-w-md w-full mx-auto bg-white rounded-2xl shadow-2xl shadow-black/40 p-7 sm:p-8 text-slate-900 border border-slate-100">
            <h2 className="text-xl font-bold text-slate-900">Sign in to your portal</h2>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              Choose your role and enter your credentials.
            </p>

            {/* Role Selector Buttons (does not expose passwords) */}
            <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 mb-4">
              {(['RESIDENT', 'MANAGER', 'ADMIN'] as LoginRoleTab[]).map((role) => {
                const info = ROLE_INFO[role];
                const Icon = info.icon;
                const active = selectedRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSelectedRole(role)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all ${
                      active
                        ? 'bg-white text-brand-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{info.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mb-5 p-3 rounded-xl bg-brand-50/70 border border-brand-100 text-xs text-slate-700">
              <span className="font-semibold text-brand-900">{activeInfo.label} Portal:</span>{' '}
              {activeInfo.description}
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder={activeInfo.placeholderEmail}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-shadow"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-shadow"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white font-semibold text-sm shadow-md shadow-brand-600/20 transition-all disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : `Sign In as ${activeInfo.label}`}
              </button>
            </form>

            {selectedRole === 'RESIDENT' && (
              <p className="text-center text-sm text-slate-500 mt-5 pt-4 border-t border-slate-100">
                New employee?{' '}
                <Link to="/register" className="text-brand-600 font-semibold hover:underline">
                  Create Resident Account
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </PublicShell>
  );
};
