export default function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 22 16" aria-hidden="true">
        <defs>
          <linearGradient id="logo-bar" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#2B6BFF" />
            <stop offset="0.55" stopColor="#6611DD" />
            <stop offset="1" stopColor="#8A2BE2" />
          </linearGradient>
        </defs>
        <rect x="4" y="0" width="10" height="3.2" rx="1.6" fill="url(#logo-bar)" />
        <rect x="0" y="6.4" width="22" height="3.2" rx="1.6" fill="url(#logo-bar)" />
        <rect x="3" y="12.8" width="14" height="3.2" rx="1.6" fill="url(#logo-bar)" />
      </svg>
      Redial
    </span>
  )
}
