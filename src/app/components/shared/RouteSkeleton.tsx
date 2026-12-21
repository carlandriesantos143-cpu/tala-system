interface RouteSkeletonProps {
  variant?: "full" | "panel";
  label?: string;
}

/**
 * Lightweight clinical skeleton shown while lazy-loaded route or admin chunks download.
 * Uses plain hairlines and respects prefers-reduced-motion via global CSS.
 */
export function RouteSkeleton({
  variant = "full",
  label = "Loading workspace...",
}: RouteSkeletonProps) {
  const containerClass =
    variant === "full"
      ? "min-h-screen w-full bg-white flex flex-col items-center justify-center p-6"
      : "h-full w-full bg-[#F8FAFC] p-8 overflow-hidden";

  if (variant === "full") {
    return (
      <div className={containerClass} role="status" aria-live="polite">
        <div className="w-full max-w-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center">
              <div className="w-4 h-4 rounded-full border-2 border-[#0F766E] border-t-transparent animate-spin" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-32 bg-[#E2E8F0] rounded" />
              <p className="text-xs text-[#64748B]">{label}</p>
            </div>
          </div>
          <div className="h-px bg-[#E2E8F0]" />
          <div className="space-y-2.5">
            <div className="h-3 w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded" />
            <div className="h-3 w-4/5 bg-[#F8FAFC] border border-[#E2E8F0] rounded" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={containerClass} role="status" aria-live="polite" aria-label={label}>
      <div className="max-w-5xl space-y-6">
        <div className="space-y-2">
          <div className="h-5 w-48 bg-[#E2E8F0] rounded" />
          <div className="h-3.5 w-72 bg-[#E2E8F0]/70 rounded" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#E2E8F0] pt-6">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-24 rounded-lg bg-white border border-[#E2E8F0] p-4 space-y-3"
            >
              <div className="h-3 w-24 bg-[#E2E8F0] rounded" />
              <div className="h-6 w-16 bg-[#E2E8F0]/80 rounded" />
            </div>
          ))}
        </div>
        <div className="h-64 rounded-lg bg-white border border-[#E2E8F0]" />
      </div>
    </div>
  );
}
