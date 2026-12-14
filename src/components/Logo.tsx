"use client";

/**
 * The BuilderIQ wordmark. Rendered as styled text — no image asset — so it stays
 * crisp at any size and picks up the surrounding theme: on the navy sidebar the
 * local CSS vars make it light, on light surfaces it sits dark. "IQ" takes the
 * brand accent colour. An optional letterspaced subtitle sits beneath it.
 */

export type LogoTone = "auto" | "chip" | "bare";

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <span className="logo-name" style={{ fontSize: Math.round(size * 0.46) }}>
      Builder<span className="logo-accent">IQ</span>
    </span>
  );
}

export function Logo({
  size = 34,
  subtitle = "BUILDER PLATFORM",
  showText = true,
  inverse = false,
}: {
  size?: number;
  subtitle?: string;
  showText?: boolean;
  /** Kept for API compatibility. */
  tone?: LogoTone;
  inverse?: boolean;
}) {
  return (
    <span className={`logo-lockup ${inverse ? "logo-inverse" : ""}`}>
      <span className="logo-text">
        <LogoMark size={size} />
        {showText && subtitle && <span className="logo-sub">{subtitle}</span>}
      </span>
    </span>
  );
}
