import { useState } from "react";
import React from "react";
import { useLocation, useNavigate } from "react-router";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  Loader2,
  AlertCircle,
  Shield,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSandboxUnlocked } from "../hooks/useConnectivity";
import type { UserRole } from "../utils/permissions";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  focusFirstInvalidField,
  validateLoginForm,
  type FieldErrors,
  type LoginField,
} from "../utils/adminValidation";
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
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<LoginField>>({});

  const activeError = error || authNotice || "";

  const handleDemoLogin = (demoRole: UserRole) => {
    clearAuthNotice();
    setError("");
    setFieldErrors({});
    enterDemoMode(demoRole);
    navigate("/admin");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const validation = validateLoginForm({ email, password });
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      focusFirstInvalidField(
        { email: "login-email", password: "login-password" },
        validation.firstErrorField,
      );
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      // 20-second timeout para sa Login (sapat na oras para sa Cold Start)
      const timeoutPromise = new Promise<{ success: boolean; error?: string }>(
        (resolve) =>
          setTimeout(
            () =>
              resolve({
                success: false,
                error:
                  "Connection Timeout: Server is waking up or internet is slow. Please try again.",
              }),
            20000,
          ),
      );

      const loginPromise = login(
        validation.value.email,
        validation.value.password,
      );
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
    <main className="min-h-dvh flex items-center justify-center px-4 py-8 sm:p-6 bg-[#F8FAFC]">
      <div className="w-full max-w-[420px] space-y-5">
        {/* Single cohesive login card */}
        <section
          aria-labelledby="login-heading"
          className="bg-white rounded-xl border border-[#E2E8F0] p-8"
        >
          {/* Centered header lockup */}
          <header className="flex flex-col items-center text-center mb-7">
            <TalaLogo size="lg" subtitle="Offline Health Guide" />
            <h1
              id="login-heading"
              className="text-lg font-semibold tracking-tight text-[#0F172A] mt-5"
            >
              Staff Portal
            </h1>
            <p className="text-sm text-[#475569] mt-1">
              Authorized health staff sign in
            </p>
          </header>

          {/* Sign-in form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Error message */}
            {activeError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg"
              >
                <AlertCircle
                  className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-[#B91C1C] text-xs leading-relaxed">
                  {activeError}
                </p>
              </div>
            )}

            {/* Email */}
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Email address
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  required
                  maxLength={EMAIL_MAX_LENGTH}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                    clearAuthNotice();
                  }}
                  placeholder="staff@tala-health.org"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email ? "login-email-error" : undefined
                  }
                  className={`w-full min-h-[48px] pl-10 pr-4 py-3 bg-white border rounded-lg text-base sm:text-sm text-[#0F172A] placeholder:text-[#64748B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] transition-colors duration-150 ${
                    fieldErrors.email
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#0F766E]"
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p
                  id="login-email-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5 leading-snug"
                >
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  maxLength={PASSWORD_MAX_LENGTH}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        password: undefined,
                      }));
                    }
                  }}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  enterKeyHint="done"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? "login-password-error" : undefined
                  }
                  className={`w-full min-h-[48px] pl-10 pr-12 py-3 bg-white border rounded-lg text-base sm:text-sm text-[#0F172A] placeholder:text-[#64748B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] transition-colors duration-150 ${
                    fieldErrors.password
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#0F766E]"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  aria-controls="login-password"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] rounded-lg transition-colors duration-150 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p
                  id="login-password-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5 leading-snug"
                >
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Primary Sign In CTA */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                aria-busy={loading}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 bg-[#0F766E] text-white rounded-lg font-semibold hover:bg-[#115E59] transition-colors duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed text-sm"
              >
                {loading ? (
                  <>
                    <Loader2
                      className="w-4 h-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </div>

            {/* Sandbox Preview Role Switcher (?sandbox=1 only) */}
            {sandboxUnlocked && (
              <div className="pt-5 mt-2 border-t border-[#E2E8F0] space-y-3">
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
                    <UserCheck
                      className="w-4 h-4 text-[#0F766E] shrink-0"
                      aria-hidden="true"
                    />
                    <span>Preview Health Staff</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin("super_admin")}
                    className="min-h-[44px] px-3 py-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                  >
                    <ShieldCheck
                      className="w-4 h-4 text-[#0F766E] shrink-0"
                      aria-hidden="true"
                    />
                    <span>Preview Super Admin</span>
                  </button>
                </div>

                <p className="text-[11px] text-[#64748B] text-center leading-snug text-pretty">
                  Opens an isolated local sandbox to test 3-tier RBAC without an
                  account. Changes never write to live Supabase and reset on
                  reload.
                </p>
              </div>
            )}
          </form>
        </section>

        {/* Quiet unified metadata footer */}
        <footer className="text-center space-y-1 px-2 text-xs font-sans text-[#64748B] leading-relaxed text-pretty">
          <p className="inline-flex items-center justify-center gap-1.5">
            <Shield
              className="w-3.5 h-3.5 text-[#64748B] shrink-0"
              aria-hidden="true"
            />
            <span>Staff session stored locally on this device.</span>
          </p>
          <p>
            Independent public health guide · Not affiliated with DOH or any
            LGU.
          </p>
        </footer>
      </div>
    </main>
  );
}
