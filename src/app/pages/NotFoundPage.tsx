import { Link } from "react-router";
import { ArrowLeft, Compass, LayoutDashboard } from "lucide-react";
import { TalaLogo } from "../components/TalaLogo";

export function NotFoundPage() {
  return (
    <main className="min-h-dvh w-full bg-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 space-y-6 text-center">
        <div className="flex justify-center">
          <TalaLogo size="md" subtitle="Offline Health Guide" />
        </div>

        <div className="space-y-2">
          <div className="w-12 h-12 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center mx-auto">
            <Compass className="w-6 h-6 text-[#0F766E]" aria-hidden="true" />
          </div>
          <p className="font-mono text-xs font-semibold text-[#64748B]">
            404 · Route Not Found
          </p>
          <h1 className="text-xl font-bold text-[#0F172A]">
            This page does not exist
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            The link you opened may be outdated or mistyped. Return to the
            offline health guide or open the staff console.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#E2E8F0]">
          <Link
            to="/app"
            className="min-h-[48px] px-4 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Health Guide</span>
          </Link>
          <Link
            to="/admin"
            className="min-h-[48px] px-4 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150"
          >
            <LayoutDashboard className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>Go to Admin</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
