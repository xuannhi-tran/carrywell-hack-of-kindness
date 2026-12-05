/** The Carrywell mark in one colour (currentColor), from .claude/design/brand/carrywell-mark-mono.svg. */
export function BrandMark({ size = 28, title, cutout = "var(--color-top-bar)" }: { size?: number; title?: string; cutout?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d="M23 21v-5a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v5" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <rect x="6" y="20" width="52" height="38" rx="11" fill="currentColor" />
      <path d="M21 29a2 2 0 0 1 2-2h13l7 7v15a2 2 0 0 1-2 2H23a2 2 0 0 1-2-2z" fill={cutout} />
      <rect x="25" y="38" width="14" height="4" rx="2" fill="currentColor" />
      <rect x="25" y="44" width="10" height="3" rx="1.5" fill="currentColor" />
    </svg>
  );
}
