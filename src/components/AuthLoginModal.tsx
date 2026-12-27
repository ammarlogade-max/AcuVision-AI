import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Mail, User, Eye, EyeOff, AlertCircle, X, LogIn, UserPlus } from 'lucide-react';
import { UserRole } from '../types/index.ts';
import { loginUser, registerUser } from '../utils/api.ts';
import { AppLanguage } from '../utils/language.ts';

interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  siteId?: string;
}

interface AuthLoginModalProps {
  isOpen: boolean;
  isBlockingGate?: boolean;
  onClose: () => void;
  onLoginSuccess: (user: AuthUser) => void;
  language?: AppLanguage;
}

export const AuthLoginModal: React.FC<AuthLoginModalProps> = ({
  isOpen,
  isBlockingGate = false,
  onClose,
  onLoginSuccess,
  language = 'en',
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!isOpen || isBlockingGate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isBlockingGate, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMessage(language === 'hi' ? 'ईमेल और पासवर्ड दोनों आवश्यक हैं।' : 'Email and password are required.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    try {
      const data =
        mode === 'login'
          ? await loginUser(email.trim(), password)
          : await registerUser(name.trim() || email.split('@')[0], email.trim(), password);

      localStorage.setItem('acuvision_token', data.token);
      localStorage.setItem('acuvision_user', JSON.stringify(data.user));
      onLoginSuccess(data.user);
      if (!isBlockingGate) onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-title"
      className={`${
        isBlockingGate
          ? 'min-h-screen flex items-center justify-center bg-slate-100 dark:bg-[#090d16] p-4'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4'
      }`}
    >
      <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1320]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="auth-dialog-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {mode === 'login'
                  ? language === 'hi'
                    ? 'AcuVision AI साइन इन'
                    : 'Sign in to AcuVision AI'
                  : language === 'hi'
                  ? 'नया सुरक्षा खाता बनाएं'
                  : 'Create Security Account'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'hi' ? 'सुरक्षित कैमरा और अलर्ट एक्सेस' : 'Authenticated CCTV monitoring console'}
              </p>
            </div>
          </div>

          {!isBlockingGate && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign-in dialog"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMessage('');
              }}
              className={`py-2 rounded-md flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? 'साइन इन' : 'Sign In'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMessage('');
              }}
              className={`py-2 rounded-md flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? 'नया खाता' : 'Create Account'}</span>
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {language === 'hi' ? 'नाम / दुकान का नाम' : 'Full Name or Shop Name'}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sharma Electronics"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {language === 'hi' ? 'ईमेल पता' : 'Email Address'}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourshop.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {language === 'hi' ? 'पासवर्ड' : 'Password'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'register' ? 8 : 1}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full pl-9 pr-11 py-2.5 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors disabled:opacity-50"
          >
            {isLoading
              ? language === 'hi'
                ? 'प्रमाणीकरण हो रहा है...'
                : 'Authenticating...'
              : mode === 'login'
              ? language === 'hi'
                ? 'साइन इन करें'
                : 'Sign In'
              : language === 'hi'
              ? 'खाता बनाएं'
              : 'Create Account'}
          </button>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center pt-1">
            {language === 'hi'
              ? 'सत्र 24 घंटे के लिए HMAC-हस्ताक्षरित टोकन द्वारा सुरक्षित रहते हैं।'
              : 'Sessions are protected with 24-hour signed authentication tokens.'}
          </p>
        </form>
      </div>
    </div>
  );
};
