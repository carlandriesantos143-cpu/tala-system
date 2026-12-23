import { useState } from "react";
import React from "react";
import { useLocation, useNavigate } from "react-router";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  Shield,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSandboxUnlocked } from "../hooks/useConnectivity";
import type { UserRole } from "../utils/permissions";
import { TalaLogo } from "../components/TalaLogo";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const sandboxUnlocked = useSandboxUnlocked(location.search);
  const { login, enterDemoMode, authNotice, clearAuthNotice } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const activeError = error || authNotice || "";

  const handleDemoLogin = (demoRole: UserRole) => {
    clearAuthNotice();
    setError("");
    enterDemoMode(demoRole);
    navigate("/admin");
  };

const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.trim()) {
      setError("Please enter your email address");
      return;
    }
    if (!password) {
      setError("Please enter your password");
      return;
    }

    setLoading(true);
    
    try {
      // 20-second timeout para sa Login (sapat na oras para sa Cold Start)
      const timeoutPromise = new Promise<{success: boolean, error?: string}>((resolve) => 
        setTimeout(() => resolve({ success: false, error: "Connection Timeout: Server is waking up or internet is slow. Please try again." }), 20000)
      );
      
      const loginPromise = login(email, password);
      const result = await Promise.race([loginPromise, timeoutPromise]);

      if (result.success) {
        navigate("/admin");
      } else {
        setError(result.error || "Login failed");
      }
    } catch (err) {
      console.error("Login Exception:", err);
      setError("Network error: Please check your internet connection.");
    } finally {
      // Garantisadong titigil ang loading spinner kahit anong mangyari!
      setLoading(false); 
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8FAFC]">
      <div className="w-full max-w-md space-y-6">
        {/* Login panel */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
          {/* Header */}
          <div className="px-8 pt-8 pb-6 flex flex-col items-center text-center border-b border-[#E2E8F0]">
            <TalaLogo size="lg" subtitle="Offline Health Guide" />
            <h1 className="text-base font-semibold text-[#0F172A] mt-4">
              Staff Portal
            </h1>
            <p className="text-xs text-[#475569] mt-0.5">
              Authorized Health Staff Sign In
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-8 space-y-5">
            {/* Error message */}
            {activeError && (
              <div className="flex items-start gap-3 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
                <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <p className="text-[#B91C1C] text-xs leading-relaxed">
                  {activeError}
                </p>
              </div>
            )}

            {/* Email */}
            <div>
              <label
                htmlFor="login-email"
                className="block text-[#475569] mb-2 font-medium text-xs"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                    clearAuthNotice();
                  }}
                  placeholder="staff@tala-health.org"
                  className="w-full min-h-[44px] pl-11 pr-4 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] transition-colors duration-150"
                  autoComplete="email"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="block text-[#475569] mb-2 font-medium text-xs"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] pl-11 pr-12 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] transition-colors duration-150"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Login button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] flex items-center justify-center gap-2.5 py-3 bg-[#0F766E] text-white rounded-lg font-semibold hover:bg-[#115E59] transition-colors duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed text-sm"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="w-4.5 h-4.5" />
                  Sign In
                </>
              )}
            </button>

            {/* Sandbox Preview Role Switcher (?sandbox=1 only) */}
            {sandboxUnlocked && (
              <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#E2E8F0]" />
                  <span className="text-[11px] font-medium text-[#64748B]">
                    Sandbox Preview
                  </span>
                  <div className="h-px flex-1 bg-[#E2E8F0]" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDemoLogin("health_staff")}
                    className="min-h-[44px] px-3 py-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
                    <span>Preview Health Staff</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin("super_admin")}
                    className="min-h-[44px] px-3 py-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
                    <span>Preview Super Admin</span>
                  </button>
                </div>

                <p className="text-[11px] text-[#64748B] text-center leading-snug">
                  Opens an isolated local sandbox to test 3-tier RBAC without an
                  account. Changes never write to live Supabase and reset on
                  reload.
                </p>
              </div>
            )}
          </form>
        </div>

        {/* Footer */}
        <div className="text-center space-y-1.5">
          <div className="flex items-center justify-center gap-2">
            <Shield className="w-3.5 h-3.5 text-[#0F766E]" />
            <span className="text-xs font-medium text-[#475569]">
              Staff session stored locally on this device
            </span>
          </div>
          <p className="text-xs font-sans text-[#64748B] leading-relaxed">
            Independent public health guide · Not affiliated with DOH or any LGU.
          </p>
        </div>
      </div>
    </div>
  );
}