// SPDX-License-Identifier: MIT
/**
 * The decaying circle shared by RELAY and FEED. The arc is the share of the window left.
 * Only stroke-dashoffset changes, so it never triggers layout.
 */
export function DecayRing({
  remaining,
  size = 28,
  label,
}: {
  remaining: number;
  size?: number;
  label?: string;
}) {
  const r = 10;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, remaining));
  return (
    <svg
      className="decay-ring"
      width={size}
      height={size}
      viewBox="0 0 28 28"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <circle className="decay-ring-track" cx="14" cy="14" r={r} />
      <circle
        className="decay-ring-arc"
        cx="14"
        cy="14"
        r={r}
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped)}
        transform="rotate(-90 14 14)"
      />
      <circle className="decay-ring-core" cx="14" cy="14" r={3 + 2 * clamped} />
    </svg>
  );
}
