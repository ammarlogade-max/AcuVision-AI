import React, { useState } from 'react';
import { 
  ShieldCheck, Lock, Mail, Key, UserCheck, AlertCircle, 
  CheckCircle2, ArrowRight, ShieldAlert, X, Eye, EyeOff
} from 'lucide-react';
import { UserRole } from '../types/index.ts';
import { loginUser } from '../utils/api.ts';

interface AuthLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: { id: string; email: string; name: string; role: UserRole; siteId?: string }) => void;
  currentRole: UserRole;
}

export const AuthLoginModal: React.FC<AuthLoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  currentRole,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isOpen) return null;

  const quickAccounts = [
    {
      role: 'super_admin' as UserRole,
      title: 'Super Admin (System Owner)',
      email: 'admin@acuvision.ai',
      password: 'adminPassword2026',
      badge: 'Owner Access Only',
      color: 'border-purple-600/60 bg-purple-950/30 text-purple-200',
      description: 'Generate activation codes, approve partner leads & view all sites',
    },
    {
      role: 'customer' as UserRole,
      title: 'Store Owner (Customer)',
      email: 'ramesh@sharma-electronics.com',
      password: 'customerPass2026',
      badge: 'Sharma Electronics',
      color: 'border-indigo-600/60 bg-indigo-950/30 text-indigo-200',
      description: 'Live 4-camera grid, real/false alert triage, WhatsApp & 1-click SOS',
    },
    {
      role: 'installer' as UserRole,
      title: 'Certified Installer Partner',
      email: 'installer@acuvision.ai',
      password: 'installerPass2026',
      badge: 'Partner Commission',
      color: 'border-emerald-600/60 bg-emerald-950/30 text-emerald-200',
      description: 'Run RTSP install wizard, test camera sub-streams, submit client leads',
    },
    {
      role: 'viewer' as UserRole,
      title: 'Store Staff / Family (Viewer)',
      email: 'pooja@gmail.com',
      password: 'viewerPass2026',
      badge: 'Read-Only Mode',
      color: 'border-slate-700 bg-slate-900 text-slate-300',
      description: 'View live surveillance and incident alerts without permission to change rules',
    },
  ];

  const handleQuickLogin = async (acc: typeof quickAccounts[0]) => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const data = await loginUser(acc.email, acc.password);
      localStorage.setItem('acuvision_token', data.token);
      localStorage.setItem('acuvision_user', JSON.stringify(data.user));
      onLoginSuccess(data.user);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setIsLoading(true);
    setErrorMessage('');
    try {
      const data = await loginUser(email, password);
      localStorage.setItem('acuvision_token', data.token);
      localStorage.setItem('acuvision_user', JSON.stringify(data.user));
      onLoginSuccess(data.user);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Invalid email or password');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-slate-950/80 gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-100 text-sm sm:text-base flex items-center gap-2 truncate">
                <span>Role Authentication & Access</span>
                <span className="hidden sm:inline text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold shrink-0">
                  RBAC
                </span>
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-400 line-clamp-1">
                Log in to switch roles (Store Owner, Admin, Installer, Staff Viewer).
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex items-center justify-center min-w-[38px] min-h-[38px] text-slate-300 hover:text-white rounded-xl bg-slate-800 border border-slate-700/60 transition-colors shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-6">
          
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Quick 1-Tap Account Switcher */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">Select Authenticated Role (1-Tap Login):</span>
              <span className="text-slate-500 font-mono text-[11px]">4 Verified Accounts</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {quickAccounts.map((acc) => {
                const isActive = currentRole === acc.role;

                return (
                  <div
                    key={acc.role}
                    onClick={() => handleQuickLogin(acc)}
                    className={`p-4 rounded-2xl border text-xs cursor-pointer transition-all hover:scale-[1.01] active:scale-[0.99] flex flex-col justify-between ${acc.color} ${
                      isActive ? 'ring-2 ring-indigo-500 shadow-lg' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-sm text-slate-100">{acc.title}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-black/40 border border-white/10">
                          {acc.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
                        {acc.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[10px]">
                      <span className="font-mono text-slate-300">{acc.email}</span>
                      <span className="text-indigo-400 font-bold flex items-center gap-0.5">
                        Log In <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="flex-shrink mx-4 text-xs font-mono text-slate-500">OR LOGIN WITH CREDENTIALS</span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>

          {/* Manual Credentials Form */}
          <form onSubmit={handleManualLogin} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@acuvision.ai or ramesh@sharma-electronics.com"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Password</label>
              <div className="relative">
                <Key className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your security password"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-9 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/30 disabled:opacity-50"
              >
                {isLoading ? 'Authenticating...' : 'Sign In'}
              </button>
            </div>
          </form>

        </div>

      </div>
    </div>
  );
};
