/** Two hillsides and a guayacán in bloom. */
export const LogoMark = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
    <rect width="32" height="32" rx="8" fill="#14523c" />
    <path d="M0 24 9 14l7 7 6-6 10 9v0a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8Z" fill="#0f8a5f" />
    <path d="M20.4 24v-8h1.2v8z" fill="#fff" />
    <circle cx="21" cy="11.5" r="5.5" fill="#f5c518" />
  </svg>
);

export const Logo = () => (
  <span className="flex items-center gap-2.5">
    <LogoMark />
    <span className="text-lg font-semibold tracking-tight">Guayacán</span>
  </span>
);
