import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

const LOBBIES = [
  {
    id: 'poker',
    title: 'Hold\'em',
    sub: 'Texas · blinds',
    fee: 'BLIND',
    prize: 'Win the pot',
    gradient: 'rush-lobby-gold',
    icon: 'poker',
    path: '/poker',
    fresh: true,
  },
  {
    id: 'rummy',
    title: 'Rummy',
    sub: '13 cards · points',
    fee: '13',
    prize: 'Win the show',
    gradient: 'rush-lobby-green',
    icon: 'rummy',
    path: '/rummy',
  },
  {
    id: 'muflis',
    title: 'Mufliss',
    sub: 'Teen Patti · low',
    fee: 'BOOT',
    prize: 'Win the pot',
    gradient: 'rush-lobby-jungle',
    icon: 'muflis',
    path: '/muflis',
    fresh: true,
  },
  {
    id: 'call-break',
    title: 'Call Break',
    sub: '5 rounds · spades',
    fee: '2×',
    prize: 'Win 2×',
    gradient: 'rush-lobby-crimson',
    icon: 'cards',
    path: '/call-break',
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
    id: 'dragon-tiger',
    title: 'Dragon Tiger',
    sub: 'Higher card wins',
    fee: 'LIVE',
    prize: 'Tie 8 : 1',
    gradient: 'rush-lobby-crimson',
    icon: 'dragon',
    path: '/dragon-tiger',
    fresh: true,
  },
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
    id: 'color',
    title: 'Color',
    sub: 'Pick a color',
    fee: 'LIVE',
    prize: 'Win 2×',
    gradient: 'rush-lobby-purple',
    icon: 'color',
    path: '/color',
  },
];

function GameIcon({ name }) {
  if (name === 'ludo') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <g className="rush-ludo-orbit">
          <g>
            <circle cx="32" cy="11" r="6.2" fill="#e53935" />
            <circle cx="32" cy="11" r="2.4" fill="#fff" />
          </g>
          <g>
            <circle cx="53" cy="32" r="6.2" fill="#43a047" />
            <circle cx="53" cy="32" r="2.4" fill="#fff" />
          </g>
          <g>
            <circle cx="32" cy="53" r="6.2" fill="#1e88e5" />
            <circle cx="32" cy="53" r="2.4" fill="#fff" />
          </g>
          <g>
            <circle cx="11" cy="32" r="6.2" fill="#f9a825" />
            <circle cx="11" cy="32" r="2.4" fill="#fff" />
          </g>
        </g>
        <g transform="translate(32 32)">
          <g className="rush-ludo-dice">
            <rect x="-10" y="-10" width="20" height="20" rx="3.4" fill="#fff" stroke="#c62828" strokeWidth="1.4" />
            <circle cx="-4.2" cy="-4.2" r="1.7" fill="#c62828" />
            <circle cx="4.2" cy="-4.2" r="1.7" fill="#c62828" />
            <circle cx="0" cy="0" r="1.7" fill="#c62828" />
            <circle cx="-4.2" cy="4.2" r="1.7" fill="#c62828" />
            <circle cx="4.2" cy="4.2" r="1.7" fill="#c62828" />
          </g>
        </g>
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
          <g className="rush-flip-coin rush-flip-coin--tail">
            <circle cx="22" cy="34" r="15" fill="url(#coin-silver)" />
            <circle cx="22" cy="34" r="11.4" fill="none" stroke="#fff" strokeWidth="1.3" />
            <text x="22" y="39.2" textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize="15" fontWeight="800" fill="#37474f">T</text>
          </g>
        </g>
        <g transform="rotate(10 42 28)">
          <g className="rush-flip-coin">
            <circle cx="42" cy="28" r="16" fill="url(#coin-gold)" />
            <circle cx="42" cy="28" r="12.2" fill="none" stroke="#fff8e1" strokeWidth="1.4" />
            <text x="42" y="33.4" textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize="16" fontWeight="800" fill="#e65100">H</text>
            <ellipse cx="35.5" cy="21.5" rx="4.5" ry="2" fill="rgba(255,255,255,0.6)" />
          </g>
        </g>
      </svg>
    );
  }
  if (name === 'color') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <g className="rush-color-ball">
          <circle cx="20" cy="20" r="9" fill="#e53935" />
          <circle cx="16.5" cy="16.5" r="2.4" fill="rgba(255,255,255,0.7)" />
        </g>
        <g className="rush-color-ball rush-color-ball--2">
          <circle cx="44" cy="20" r="9" fill="#43a047" />
          <circle cx="40.5" cy="16.5" r="2.4" fill="rgba(255,255,255,0.7)" />
        </g>
        <g className="rush-color-ball rush-color-ball--3">
          <circle cx="20" cy="44" r="9" fill="#1e88e5" />
          <circle cx="16.5" cy="40.5" r="2.4" fill="rgba(255,255,255,0.7)" />
        </g>
        <g className="rush-color-ball rush-color-ball--4">
          <circle cx="44" cy="44" r="9" fill="#f9a825" />
          <circle cx="40.5" cy="40.5" r="2.4" fill="rgba(255,255,255,0.7)" />
        </g>
      </svg>
    );
  }
  if (name === 'aviator') {
    return <img className="rush-aviator-plane" src="/aviator-plane.png" alt="" />;
  }
  if (name === 'dragon') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <g transform="rotate(-14 22 34)">
          <rect x="8" y="14" width="26" height="36" rx="3.2" fill="#9d1c28" stroke="#ffd56a" strokeWidth="1.3" />
          <text x="16" y="36" textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize="14" fontWeight="800" fill="#ffd56a">D</text>
        </g>
        <g transform="rotate(12 44 32)">
          <rect x="32" y="12" width="26" height="36" rx="3.2" fill="#f0c14b" stroke="#fff4c2" strokeWidth="1.3" />
          <text x="45" y="34" textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize="14" fontWeight="800" fill="#6a3b00">T</text>
        </g>
      </svg>
    );
  }
  if (name === 'poker') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <rect x="8" y="16" width="22" height="32" rx="3" fill="#fff" stroke="#f0c14b" strokeWidth="1.2" transform="rotate(-12 19 32)" />
        <text x="12" y="30" fontFamily="Poppins, sans-serif" fontSize="11" fontWeight="800" fill="#c62828">A</text>
        <rect x="34" y="16" width="22" height="32" rx="3" fill="#fff" stroke="#f0c14b" strokeWidth="1.2" transform="rotate(10 45 32)" />
        <text x="40" y="30" fontFamily="Poppins, sans-serif" fontSize="11" fontWeight="800" fill="#1a1a1a">K</text>
      </svg>
    );
  }
  if (name === 'muflis') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <g transform="rotate(-18 18 36)">
          <rect x="6" y="16" width="22" height="32" rx="3" fill="#7f1028" stroke="#ffe082" strokeWidth="1.2" />
        </g>
        <g transform="rotate(16 46 34)">
          <rect x="36" y="14" width="22" height="32" rx="3" fill="#1b3a2f" stroke="#ffe082" strokeWidth="1.2" />
        </g>
        <rect x="20" y="12" width="24" height="36" rx="3.2" fill="#fff" stroke="#f0c14b" strokeWidth="1.3" />
        <text x="24" y="28" fontFamily="Poppins, sans-serif" fontSize="12" fontWeight="800" fill="#1a1a1a">2</text>
        <text x="32" y="42" fontFamily="Poppins, sans-serif" fontSize="13" fontWeight="800" fill="#1a1a1a">♠</text>
      </svg>
    );
  }
  if (name === 'rummy') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden>
        <g transform="rotate(-16 22 34)">
          <rect x="8" y="14" width="26" height="36" rx="3" fill="#1b3a2f" stroke="#ffe082" strokeWidth="1.2" />
          <text x="13" y="28" fontFamily="Poppins, sans-serif" fontSize="11" fontWeight="800" fill="#ffe082">J</text>
        </g>
        <g transform="rotate(14 44 32)">
          <rect x="32" y="12" width="26" height="36" rx="3" fill="#7f1028" stroke="#ffe082" strokeWidth="1.2" />
          <text x="37" y="26" fontFamily="Poppins, sans-serif" fontSize="11" fontWeight="800" fill="#ffe082">K</text>
        </g>
        <rect x="18" y="16" width="28" height="38" rx="3.5" fill="#fff" stroke="#f0c14b" strokeWidth="1.3" />
        <text x="23" y="32" fontFamily="Poppins, sans-serif" fontSize="13" fontWeight="800" fill="#c62828">A</text>
        <text x="34" y="46" fontFamily="Poppins, sans-serif" fontSize="14" fontWeight="800" fill="#c62828">♥</text>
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
            className={`rush-lobby-card ${lobby.gradient}${lobby.hot || lobby.fresh ? ' has-hot' : ''}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => navigate(lobby.path)}
          >
            {lobby.fresh && <span className="rush-new-tag">NEW</span>}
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
