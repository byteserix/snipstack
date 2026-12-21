export function SnipStackMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect
        x="3"
        y="13"
        width="18"
        height="6"
        rx="1.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.4"
      />
      <rect
        x="3"
        y="9"
        width="18"
        height="6"
        rx="1.2"
        fill="var(--surface)"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.72"
      />
      <rect
        x="3"
        y="5"
        width="18"
        height="6"
        rx="1.2"
        fill="var(--surface)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect x="6" y="7" width="5" height="2" rx="0.6" fill="var(--accent)" />
      <line
        x1="13"
        y1="8"
        x2="18"
        y2="8"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="square"
      />
    </svg>
  );
}
