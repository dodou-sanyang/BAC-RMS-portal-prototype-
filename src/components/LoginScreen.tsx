import React, { useState } from 'react';
import { StaffAccount } from '../types';
import { verifyStaffLogin } from '../services/staffAuth';
import { CouncilEmblem } from '../utils/councilEmblem';
import { Lock, KeyRound, Eye, EyeOff, AlertCircle, ShieldCheck, ChevronDown, ChevronUp } from 'lucide-react';

interface LoginScreenProps {
  staffAccounts: StaffAccount[];
  onLoginSuccess: (user: StaffAccount) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  staffAccounts,
  onLoginSuccess
}) => {
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [showStarterRef, setShowStarterRef] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsVerifying(true);
    try {
      const result = await verifyStaffLogin(staffAccounts, identifier, password);
      if (result.ok) {
        onLoginSuccess(result.user);
      } else {
        setError(result.error);
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const quickFill = (id: string, pw: string) => {
    setIdentifier(id);
    setPassword(pw);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col justify-between font-sans text-gray-800">
      {/* Top Municipal Accent Strip */}
      <div className="h-1.5 bg-[#d4af37] w-full" />

      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
            {/* Header */}
            <div className="bg-[#374151] text-white px-6 py-5 border-b-4 border-[#d4af37] flex items-center gap-3.5">
              <CouncilEmblem size={48} />
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight">
                  Brikama Area Council
                </h1>
                <p className="text-xs text-gray-300 mt-0.5">
                  Property Rates Management System &middot; Staff Portal
                </p>
              </div>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Officer Sign In</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter your Council Staff ID / PIN and password to access your assigned portal.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Staff ID or PIN
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    autoComplete="username"
                    placeholder="e.g. MGR-1001 or 2001"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg font-mono text-sm focus:ring-2 focus:ring-[#374151] focus:border-transparent outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#374151] focus:border-transparent outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4 text-[#d4af37]" />
                <span>{isVerifying ? 'Verifying Credentials...' : 'Sign In to Portal'}</span>
              </button>

              {/* Starter Reference Drawer */}
              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowStarterRef((prev) => !prev)}
                  className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-slate-900 py-1 cursor-pointer"
                >
                  <span>Starter Role Credentials Reference</span>
                  {showStarterRef ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                {showStarterRef && (
                  <div className="mt-2 p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                      <div>
                        <span className="font-bold text-slate-900 block">
                          Manager (Administrator &middot; All Zones)
                        </span>
                        <span className="font-mono text-slate-600">
                          ID/PIN: MGR-1001 or 1001 &middot; PW: manager123
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => quickFill('MGR-1001', 'manager123')}
                        className="px-2 py-1 bg-[#374151] text-white rounded font-semibold hover:bg-[#4b5563] cursor-pointer shrink-0"
                      >
                        Fill
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                      <div>
                        <span className="font-bold text-slate-900 block">
                          Collector &middot; Jabang Zone Only
                        </span>
                        <span className="font-mono text-slate-600">
                          ID/PIN: COL-2001 or 2001 &middot; PW: collector123
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => quickFill('COL-2001', 'collector123')}
                        className="px-2 py-1 bg-white text-slate-800 border border-slate-300 rounded font-semibold hover:bg-slate-100 cursor-pointer shrink-0"
                      >
                        Fill
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900 block">
                          Collector &middot; Brusubi Zone Only
                        </span>
                        <span className="font-mono text-slate-600">
                          ID/PIN: COL-2002 or 2002 &middot; PW: collector123
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => quickFill('COL-2002', 'collector123')}
                        className="px-2 py-1 bg-white text-slate-800 border border-slate-300 rounded font-semibold hover:bg-slate-100 cursor-pointer shrink-0"
                      >
                        Fill
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>

      <footer className="py-4 text-center text-xs text-slate-500">
        Brikama Area Council &middot; West Coast Region &middot; Republic of The Gambia
      </footer>
    </div>
  );
};
