/**
 * OrderTidy brand mark (stacked order cards settling into one checked sheet).
 * Decorative by default: pair it with visible text or an aria-label on the parent.
 */
export function BrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#1B4332" />
      <rect x="25" y="10" width="27" height="36" rx="6" fill="#FAF7F2" opacity="0.3" />
      <rect x="20" y="14" width="27" height="36" rx="6" fill="#FAF7F2" opacity="0.55" />
      <rect x="14" y="18" width="27" height="36" rx="6" fill="#FAF7F2" />
      <path
        d="M20 29l4 4 8-8"
        stroke="#1B4332"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="20" y1="39" x2="35" y2="39" stroke="#2D6A4F" strokeWidth="3" strokeLinecap="round" />
      <line x1="20" y1="45" x2="30" y2="45" stroke="#F4D35E" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
