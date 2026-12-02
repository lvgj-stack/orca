export function MeegoIcon({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor">
      {/* A neutral work-item flow glyph: two linked nodes over a board. */}
      <rect x="3" y="3" width="18" height="18" rx="4" strokeWidth="2" />
      <circle cx="8.5" cy="9" r="2" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="15" r="2" fill="currentColor" stroke="none" />
      <path d="M8.5 11v1.5a2.5 2.5 0 0 0 2.5 2.5h2.5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
