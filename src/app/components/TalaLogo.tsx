import { useId } from "react";

export interface TalaLogoProps {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  subtitle?: string;
  iconOnly?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    container: "gap-2.5",
    icon: "w-7 h-7",
    wordmark: "text-[15px] leading-none",
    subtitle: "text-[11px] leading-tight mt-0.5",
  },
  md: {
    container: "gap-2.5",
    icon: "w-9 h-9",
    wordmark: "text-lg leading-none",
    subtitle: "text-xs leading-tight mt-0.5",
  },
  lg: {
    container: "gap-3",
    icon: "w-11 h-11",
    wordmark: "text-2xl leading-none",
    subtitle: "text-xs leading-tight mt-1",
  },
} as const;

export const TALA_STAR_PATH =
  "M20 2 C21.2 13.5 26.5 18.8 38 20 C26.5 21.2 21.2 26.5 20 38 C18.8 26.5 13.5 21.2 2 20 C13.5 18.8 18.8 13.5 20 2 Z";

export function TalaLogo({
  size = "md",
  showSubtitle = true,
  subtitle = "Offline Health Guide",
  iconOnly = false,
  className = "",
}: TalaLogoProps) {
  const gradientId = useId();
  const styles = SIZE_STYLES[size];

  const mark = (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${styles.icon} shrink-0`}
      role={iconOnly ? "img" : undefined}
      aria-label={iconOnly ? "TALA" : undefined}
      aria-hidden={iconOnly ? undefined : true}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="4"
          y1="4"
          x2="36"
          y2="36"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      <path d={TALA_STAR_PATH} fill={`url(#${gradientId})`} />
    </svg>
  );

  if (iconOnly) {
    return (
      <span className={`inline-flex items-center justify-center ${className}`}>
        {mark}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center ${styles.container} select-none ${className}`}
    >
      {mark}
      <span className="flex flex-col items-start justify-center min-w-0 text-left">
        <span
          className={`font-bold tracking-tight text-[#0F766E] whitespace-nowrap ${styles.wordmark}`}
        >
          TALA
        </span>
        {showSubtitle && subtitle && (
          <span
            className={`font-medium text-[#475569] whitespace-nowrap ${styles.subtitle}`}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
