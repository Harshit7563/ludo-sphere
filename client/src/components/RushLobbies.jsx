import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

const LOBBIES = [
  {
    id: 'ludo',
    title: 'Ludo',
    sub: '2 or 4 players',
    fee: 'FREE',
    prize: 'Up to ₹9K',
    gradient: 'rush-lobby-orange',
    icon: 'ludo',
    path: '/matchmaking?mode=2p',
    hot: true,
  },
  {
    id: 'head-tail',
    title: 'Head & Tail',
    sub: 'Instant flip',
    fee: '2×',
    prize: 'Win 2×',
    gradient: 'rush-lobby-gold',
    icon: 'flip',
    path: '/head-tail',
  },
  {
    id: 'color',
    title: 'Color',
    sub: 'Pick a color',
    fee: 'LIVE',
    prize: 'Win 2×',
    gradient: 'rush-lobby-purple',
    icon: 'color',
    path: '/color',
  },
  {
    id: 'aviator',
    title: 'Aviator',
    sub: 'Cash out in time',
    fee: 'LIVE',
    prize: 'Ride up',
    gradient: 'rush-lobby-cyan',
    icon: 'aviator',
    path: '/aviator',
  },
  {
    id: 'call-break',
    title: 'Call Break',
    sub: '4 players · spades',
    fee: '2×',
    prize: 'Win 2×',
    gradient: 'rush-lobby-crimson',
    icon: 'cards',
    path: '/call-break',
  },
];

function Pawn({ color, x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="16.5" rx="8.2" ry="2.3" fill="rgba(0,0,0,0.28)" />
      <path
        fill={color}
        d="M0 1.2c3.3 0 5.6 2.2 5.6 5.1 0 1.7-1 3.1-2.4 3.9l2.4 5.2H-5.6l2.4-5.2C-4.6 9.4-5.6 8-5.6 6.3-5.6 3.4-3.3 1.2 0 1.2z"
      />
      <rect x="-7" y="15" width="14" height="3" rx="1.4" fill={color} />
      <ellipse cx="-1.7" cy="5.4" rx="1.8" ry="1.1" fill="rgba(255,255,255,0.7)" />
    </g>
  );
}

function GameIcon({ name }) {
  if (name === 'ludo') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <Pawn color="#ff1744" x="16" y="6" />
        <Pawn color="#00c853" x="48" y="6" />
        <Pawn color="#ffd600" x="16" y="36" />
        <Pawn color="#2979ff" x="48" y="36" />
      </svg>
    );
  }
  if (name === 'flip') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <defs>
          <linearGradient id="coin-silver" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="55%" stopColor="#c5ccd6" />
            <stop offset="100%" stopColor="#8d97a6" />
          </linearGradient>
          <linearGradient id="coin-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff4c2" />
            <stop offset="45%" stopColor="#ffc107" />
            <stop offset="100%" stopColor="#f57f17" />
          </linearGradient>
        </defs>
        <g transform="rotate(-14 22 34)">
          <circle cx="22" cy="34" r="15" fill="url(#coin-silver)" />
          <circle cx="22" cy="34" r="11.4" fill="none" stroke="#fff" strokeWidth="1.3" />
          <text x="22" y="39.2" textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize="15" fontWeight="800" fill="#37474f">T</text>
        </g>
        <g transform="rotate(10 42 28)">
          <circle cx="42" cy="28" r="16" fill="url(#coin-gold)" />
          <circle cx="42" cy="28" r="12.2" fill="none" stroke="#fff8e1" strokeWidth="1.4" />
          <text x="42" y="33.4" textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize="16" fontWeight="800" fill="#e65100">H</text>
          <ellipse cx="35.5" cy="21.5" rx="4.5" ry="2" fill="rgba(255,255,255,0.6)" />
        </g>
      </svg>
    );
  }
  if (name === 'color') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="16" r="13" fill="#ff1744" />
        <ellipse cx="27" cy="12" rx="4" ry="2" fill="rgba(255,255,255,0.6)" />
        <circle cx="16" cy="46" r="13" fill="#00e676" />
        <ellipse cx="11" cy="42" rx="4" ry="2" fill="rgba(255,255,255,0.55)" />
        <circle cx="48" cy="46" r="13" fill="#7c4dff" />
        <ellipse cx="43" cy="42" rx="4" ry="2" fill="rgba(255,255,255,0.55)" />
      </svg>
    );
  }
  if (name === 'aviator') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <path d="M10 50c6-1 12-4 16-9" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0.5 5" />
        <g transform="translate(32 33) rotate(-18) scale(2.7) translate(-12 -10)">
          <path
            fill="#ff5252"
            d="M12 2.2c.7 0 1.2.6 1.2 1.3v4.2l6.4 4v1.7l-6.4-2V16l1.6 1.2v1.3L12 17.6 10.4 18.5V17.2L12 16v-4.6l-6.4 2V11.7l6.4-4V3.5c0-.7.5-1.3 1.2-1.3z"
          />
          <path fill="#fff" d="M11.2 6.2h1.6v3.2h-1.6z" opacity="0.9" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" aria-hidden>
      <g transform="rotate(10 40 32)">
        <rect x="22" y="8" width="28" height="40" rx="3.5" fill="#7f1028" stroke="#ffd54f" strokeWidth="1.2" />
      </g>
      <g transform="rotate(-8 30 34)">
        <rect x="12" y="10" width="30" height="42" rx="3.5" fill="#fff" />
        <text x="16" y="22" fontFamily="Poppins, sans-serif" fontSize="9" fontWeight="800" fill="#1a1a1a">A</text>
        <path fill="#1a1a1a" d="M27 40c-6.2-4.6-10-9.2-10-13.6 0-3.8 2.8-6.4 6.4-6.4 1.8 0 3.2.7 3.6 1.8.4-1.1 1.8-1.8 3.6-1.8 3.6 0 6.4 2.6 6.4 6.4 0 4.4-3.8 9-10 13.6z" />
        <path fill="#1a1a1a" d="M24.6 39.2h4.8l1.3 5.2h-7.4z" />
      </g>
    </svg>
  );
}

export default function RushLobbies() {
  const navigate = useNavigate();

  return (
    <section className="rush-lobbies">
      <div className="rush-section-head">
        <h2>
          <span className="rush-bolt-electric" aria-hidden="true">
            <span className="rush-bolt-glow" />
            <span className="rush-bolt-core">⚡</span>
            <span className="rush-bolt-arc rush-bolt-arc-1" />
            <span className="rush-bolt-arc rush-bolt-arc-2" />
          </span>
          BATTLE LOBBIES
        </h2>
        <span className="rush-live">
          <span className="rush-live-dot" aria-hidden />
          LIVE
        </span>
      </div>

      <div className="rush-lobby-grid rush-lobby-grid--games">
        {LOBBIES.map((lobby, i) => (
          <motion.button
            key={lobby.id}
            type="button"
            className={`rush-lobby-card ${lobby.gradient}${lobby.hot ? ' has-hot' : ''}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => navigate(lobby.path)}
          >
            {lobby.hot && (
              <span className="rush-hot-tag">
                <svg className="rush-hot-icon" width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <defs>
                    <linearGradient id="hot-flame" x1="12" y1="2" x2="12" y2="22">
                      <stop offset="0%" stopColor="#fff176" />
                      <stop offset="50%" stopColor="#ff9100" />
                      <stop offset="100%" stopColor="#ff1744" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M12 22c4-2.5 6.5-6 6.5-10.5C18.5 7 15.5 4 12 2 8.5 4 5.5 7 5.5 11.5 5.5 16 8 19.5 12 22z"
                    fill="url(#hot-flame)"
                    stroke="rgba(255,255,255,0.4)"
                    strokeWidth="1"
                  />
                </svg>
                <span>HOT</span>
              </span>
            )}
            <div className="rush-lobby-top">
              <span className={`rush-lobby-icon rush-lobby-icon-${lobby.icon}`}>
                <GameIcon name={lobby.icon} />
              </span>
              <div className="rush-lobby-top-right">
                <span className="rush-lobby-fee">{lobby.fee}</span>
              </div>
            </div>
            <h3>{lobby.title}</h3>
            <p className="rush-lobby-sub">{lobby.sub}</p>
            <div className="rush-lobby-meta">
              <span>{lobby.prize}</span>
              <span className="rush-lobby-play">PLAY →</span>
            </div>
          </motion.button>
        ))}
      </div>
    </section>
  );
}
