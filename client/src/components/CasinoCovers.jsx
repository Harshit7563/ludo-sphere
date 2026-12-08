function LogoCover({ id }) {
  if (id === 'break') {
    return (
      <svg viewBox="0 0 120 78" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="120" height="78" fill="#141418" />
        <rect x="8" y="10" width="28" height="40" rx="3" fill="#fff" transform="rotate(-12 22 30)" />
        <rect x="28" y="8" width="28" height="40" rx="3" fill="#ffebee" />
        <text x="34" y="34" fontSize="16" fill="#d50000">♥</text>
        <text x="62" y="52" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill="#ffe082">BREAK</text>
      </svg>
    );
  }
  if (id === 'flip') {
    return (
      <svg viewBox="0 0 120 78" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <defs>
          <linearGradient id="flipbg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#7e57c2" />
            <stop offset="1" stopColor="#311b92" />
          </linearGradient>
        </defs>
        <rect width="120" height="78" fill="url(#flipbg)" />
        <circle cx="36" cy="36" r="18" fill="#ffd54f" stroke="#fff8e1" strokeWidth="3" />
        <text x="36" y="42" textAnchor="middle" fontSize="16" fontFamily="Arial Black, sans-serif" fill="#6d4c00">₹</text>
        <text x="64" y="46" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill="#fff">FLIP</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 78" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="ludobg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb300" />
          <stop offset="1" stopColor="#e65100" />
        </linearGradient>
      </defs>
      <rect width="120" height="78" fill="url(#ludobg)" />
      <circle cx="18" cy="22" r="7" fill="#e53935" />
      <circle cx="34" cy="18" r="7" fill="#fdd835" />
      <circle cx="22" cy="38" r="7" fill="#1e88e5" />
      <circle cx="38" cy="36" r="7" fill="#43a047" />
      <text x="50" y="48" fontSize="24" fontFamily="Impact, Arial Black, sans-serif" fill="#fff8e1">LUDO</text>
    </svg>
  );
}

function PosterCover({ art, title }) {
  const common = { viewBox: '0 0 160 112', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': true };
  if (art === 'cards') {
    return (
      <svg {...common}>
        <rect width="160" height="112" fill="#5c1018" />
        <rect x="28" y="8" width="36" height="52" rx="4" fill="#fff" transform="rotate(-16 46 34)" />
        <rect x="52" y="6" width="36" height="52" rx="4" fill="#fff" transform="rotate(-4 70 32)" />
        <rect x="76" y="10" width="36" height="52" rx="4" fill="#fff" transform="rotate(12 94 36)" />
        <text x="58" y="40" fontSize="18" fill="#111">♠</text>
        <text x="78" y="38" fontSize="18" fill="#d50000">♥</text>
        <text x="98" y="46" fontSize="18" fill="#d50000">♦</text>
        <text x="80" y="96" textAnchor="middle" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill="#fff4c2">{title}</text>
      </svg>
    );
  }
  if (art === 'squad') {
    return (
      <svg {...common}>
        <rect width="160" height="112" fill="#4a148c" />
        <circle cx="40" cy="36" r="14" fill="#ff8a80" />
        <circle cx="70" cy="28" r="14" fill="#ffe082" />
        <circle cx="100" cy="36" r="14" fill="#80deea" />
        <circle cx="80" cy="54" r="14" fill="#ce93d8" />
        <text x="80" y="96" textAnchor="middle" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill="#fff">{title}</text>
      </svg>
    );
  }
  if (art === 'coin') {
    return (
      <svg {...common}>
        <defs>
          <radialGradient id="coinface" cx="40%" cy="35%" r="65%">
            <stop offset="0" stopColor="#fff8e1" />
            <stop offset="45%" stopColor="#ffca28" />
            <stop offset="100%" stopColor="#ef6c00" />
          </radialGradient>
        </defs>
        <rect width="160" height="112" fill="#01579b" />
        <circle cx="80" cy="42" r="28" fill="url(#coinface)" stroke="#fff8e1" strokeWidth="3" />
        <text x="80" y="50" textAnchor="middle" fontSize="22" fontFamily="Arial Black, sans-serif" fill="#6d4c00">₹</text>
        <text x="80" y="98" textAnchor="middle" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill="#fff8e1">{title}</text>
      </svg>
    );
  }
  if (art === 'crown') {
    return (
      <svg {...common}>
        <rect width="160" height="112" fill="#ef6c00" />
        <path d="M30 58 L48 28 L64 50 L80 18 L96 50 L112 28 L130 58 Z" fill="#ffe082" stroke="#fff" strokeWidth="2" />
        <rect x="36" y="58" width="88" height="12" rx="2" fill="#ffd54f" />
        <text x="80" y="98" textAnchor="middle" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill="#fff8e1">{title}</text>
      </svg>
    );
  }
  if (art === 'key') {
    return (
      <svg {...common}>
        <rect width="160" height="112" fill="#006064" />
        <circle cx="62" cy="42" r="16" fill="none" stroke="#e0f7fa" strokeWidth="6" />
        <rect x="76" y="36" width="40" height="8" rx="2" fill="#e0f7fa" />
        <rect x="104" y="36" width="6" height="16" fill="#e0f7fa" />
        <text x="80" y="98" textAnchor="middle" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill="#e0f7fa">{title}</text>
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect width="160" height="112" fill="#1b5e20" />
      <rect x="22" y="10" width="116" height="68" rx="6" fill="#0d3d1c" stroke="#ffe082" strokeWidth="2" />
      <rect x="70" y="10" width="20" height="68" fill="#146c34" />
      <rect x="22" y="34" width="116" height="20" fill="#146c34" />
      <circle cx="40" cy="24" r="8" fill="#e53935" />
      <circle cx="120" cy="24" r="8" fill="#fdd835" />
      <circle cx="40" cy="64" r="8" fill="#1e88e5" />
      <circle cx="120" cy="64" r="8" fill="#66bb6a" />
      <text x="80" y="102" textAnchor="middle" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill="#fff8e1">{title}</text>
    </svg>
  );
}

function PromoCover({ kind }) {
  if (kind === 'prize') {
    return (
      <svg viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="90" height="120" fill="#1a237e" />
        <rect x="22" y="18" width="46" height="36" rx="4" fill="#5c6bc0" />
        <path d="M22 28h46M45 18v36" stroke="#ffe082" strokeWidth="4" />
        <circle cx="24" cy="78" r="8" fill="#ffd54f" />
        <circle cx="45" cy="86" r="10" fill="#ffe082" />
        <circle cx="66" cy="76" r="7" fill="#ffb300" />
      </svg>
    );
  }
  if (kind === 'daily') {
    return (
      <svg viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="90" height="120" fill="#b71c1c" />
        <circle cx="28" cy="24" r="10" fill="#ffd54f" />
        <circle cx="52" cy="18" r="7" fill="#ffe082" />
        <circle cx="68" cy="32" r="9" fill="#ffb300" />
        <circle cx="40" cy="48" r="12" fill="#fff8e1" />
        <text x="40" y="53" textAnchor="middle" fontSize="12" fontFamily="Arial Black, sans-serif" fill="#e65100">₹</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="vipg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe082" />
          <stop offset="1" stopColor="#ef6c00" />
        </linearGradient>
      </defs>
      <rect width="90" height="120" fill="url(#vipg)" />
      <path d="M22 46 L34 24 L45 40 L56 18 L67 46 Z" fill="#fff8e1" />
      <rect x="24" y="46" width="42" height="8" fill="#fff" />
    </svg>
  );
}

export { LogoCover, PosterCover, PromoCover };
