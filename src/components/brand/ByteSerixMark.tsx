export function ByteSerixMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="5.5" height="5.5" rx="0.8" fill="currentColor" />
      <rect x="9.25" y="2" width="5.5" height="5.5" rx="0.8" fill="currentColor" />
      <rect x="16.5" y="2" width="5.5" height="5.5" rx="0.8" fill="var(--byteserix-mark)" />
      <rect x="2" y="9.25" width="5.5" height="5.5" rx="0.8" fill="currentColor" />
      <rect x="9.25" y="9.25" width="5.5" height="5.5" rx="0.8" fill="var(--byteserix-mark)" />
      <rect x="16.5" y="9.25" width="5.5" height="5.5" rx="0.8" fill="currentColor" fillOpacity="0.28" />
      <rect x="2" y="16.5" width="5.5" height="5.5" rx="0.8" fill="currentColor" />
      <rect x="9.25" y="16.5" width="5.5" height="5.5" rx="0.8" fill="currentColor" />
      <rect x="16.5" y="16.5" width="5.5" height="5.5" rx="0.8" fill="currentColor" />
    </svg>
  );
}
