import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAvatarSrc, getAvatarName } from '../data/kungFuPandaAvatars';
import { useDailySpin } from '../hooks/useDailySpin';

const LOGO_ART = {
  ludo: '/home/home-logo-ludo.jpg',
  break: '/home/home-logo-break.jpg',
  flip: '/home/home-logo-flip.jpg',
};

const POSTER_ART = {
  battle: '/home/home-poster-1v1.jpg',
  cards: '/home/home-poster-break.jpg',
  squad: '/home/home-poster-2v2.jpg',
  coin: '/home/home-poster-flip.jpg',
  crown: '/home/home-poster-cup.jpg',
  key: '/home/home-poster-room.jpg',
};

const CATEGORIES = [
  { id: 'hot', label: 'HOT' },
  { id: 'casino', label: 'CASINO' },
  { id: 'slot', label: 'SLOT' },
  { id: 'games', label: 'GAMES' },
  { id: 'fishing', label: 'FISHING' },
];

const LOBBIES = {
  hot: {
    logos: [
      { id: 'ludo', name: 'LUDO', path: '/matchmaking?mode=2p' },
      { id: 'break', name: 'BREAK', path: '/call-break' },
      { id: 'flip', name: 'FLIP', path: '/head-tail' },
    ],
    posters: [
      { art: 'battle', title: '1v1', caption: 'Ludo Battle', path: '/matchmaking?mode=2p' },
      { art: 'cards', title: 'BREAK', caption: 'Call Break', path: '/call-break' },
      { art: 'squad', title: '2v2', caption: 'Team Ludo', path: '/matchmaking?mode=4p' },
      { art: 'coin', title: 'FLIP', caption: 'Head & Tail', path: '/head-tail' },
      { art: 'crown', title: 'CUP', caption: 'Tournament', path: '/tournaments' },
      { art: 'key', title: 'ROOM', caption: 'Private Room', path: '/create-room' },
    ],
  },
  casino: {
    logos: [
      { id: 'break', name: 'BREAK', path: '/call-break' },
      { id: 'flip', name: 'FLIP', path: '/head-tail' },
      { id: 'ludo', name: 'LUDO', path: '/matchmaking?mode=2p' },
    ],
    posters: [
      { art: 'cards', title: 'BREAK', caption: 'Call Break', path: '/call-break' },
      { art: 'coin', title: 'FLIP', caption: 'Head & Tail', path: '/head-tail' },
      { art: 'cards', title: 'TABLE', caption: 'High Table', path: '/call-break' },
      { art: 'coin', title: '2×', caption: 'Quick Flip', path: '/head-tail' },
      { art: 'crown', title: 'CUP', caption: 'Tournament', path: '/tournaments' },
      { art: 'key', title: 'ROOM', caption: 'Private Room', path: '/create-room' },
    ],
  },
  slot: {
    logos: [
      { id: 'flip', name: 'FLIP', path: '/head-tail' },
      { id: 'ludo', name: 'LUDO', path: '/rewards' },
      { id: 'break', name: 'SPIN', path: '/rewards' },
    ],
    posters: [
      { art: 'coin', title: 'DAILY', caption: 'Daily Spin', path: '/rewards' },
      { art: 'crown', title: 'BONUS', caption: 'Rewards', path: '/rewards' },
      { art: 'coin', title: 'FLIP', caption: 'Head & Tail', path: '/head-tail' },
      { art: 'battle', title: '1v1', caption: 'Ludo Battle', path: '/matchmaking?mode=2p' },
      { art: 'cards', title: 'BREAK', caption: 'Call Break', path: '/call-break' },
      { art: 'key', title: 'EARN', caption: 'Refer & Earn', path: '/referral' },
    ],
  },
  games: {
    logos: [
      { id: 'ludo', name: '1V1', path: '/matchmaking?mode=2p' },
      { id: 'break', name: '2V2', path: '/matchmaking?mode=4p' },
      { id: 'flip', name: 'CUP', path: '/tournaments' },
    ],
    posters: [
      { art: 'battle', title: '1v1', caption: 'Quick Match', path: '/matchmaking?mode=2p' },
      { art: 'squad', title: '2v2', caption: 'Team Battle', path: '/matchmaking?mode=4p' },
      { art: 'crown', title: 'CUP', caption: 'Tournament', path: '/tournaments' },
      { art: 'key', title: 'JOIN', caption: 'Join Room', path: '/join-room' },
      { art: 'cards', title: 'BREAK', caption: 'Call Break', path: '/call-break' },
      { art: 'coin', title: 'RANK', caption: 'Leaderboard', path: '/leaderboard' },
    ],
  },
  fishing: {
    logos: [
      { id: 'flip', name: 'WIN', path: '/head-tail' },
      { id: 'ludo', name: 'LUDO', path: '/matchmaking?mode=2p' },
      { id: 'break', name: 'CUP', path: '/tournaments' },
    ],
    posters: [
      { art: 'coin', title: 'CATCH', caption: 'Head & Tail', path: '/head-tail' },
      { art: 'battle', title: '1v1', caption: 'Ludo Battle', path: '/matchmaking?mode=2p' },
      { art: 'crown', title: 'CUP', caption: 'Tournament', path: '/tournaments' },
      { art: 'key', title: 'EARN', caption: 'Refer & Earn', path: '/referral' },
      { art: 'cards', title: 'BREAK', caption: 'Call Break', path: '/call-break' },
      { art: 'squad', title: 'PALS', caption: 'Friends', path: '/friends' },
    ],
  },
};

const TICKER = [
  'Player*****49 successfully withdrew ₹5,000',
  'Player*****12 won ₹2,500 in Call Break',
  'Player*****88 successfully withdrew ₹1,200',
  'Player*****03 won ₹9,000 in Ludo',
  'Player*****21 won ₹750 in Head & Tail',
];

function money(value) {
  const amount = Number(value) || 0;
  return amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function vipLevel(user) {
  const won = Number(user?.total_won) || 0;
  if (won >= 50000) return 3;
  if (won >= 10000) return 2;
  if (won >= 1000) return 1;
  return 0;
}

function CatIcon({ id }) {
  if (id === 'hot') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden>
        <path fill="#ffd54f" d="M16 29c7-3.2 10-8.2 10-14C26 8.5 21 5 16 2 11 5 6 8.5 6 15c0 5.8 3 10.8 10 14z" />
        <path fill="#ff6d00" d="M16 25c4-2 6-5.2 6-9.2C22 12 19 9.2 16 7c-3 2.2-6 5-6 8.8 0 4 2 7.2 6 9.2z" />
        <path fill="#ffeb3b" d="M16 21c2-1.2 3-3 3-5.2 0-2-1.4-3.4-3-5-1.6 1.6-3 3-3 5 0 2.2 1 4 3 5.2z" />
      </svg>
    );
  }
  if (id === 'casino') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden>
        <rect x="6" y="5" width="16" height="22" rx="2" fill="#fff" transform="rotate(-8 14 16)" />
        <rect x="11" y="6" width="16" height="22" rx="2" fill="#fff" />
        <text x="15" y="21" fontSize="12" fill="#d50000" fontFamily="Georgia">A</text>
      </svg>
    );
  }
  if (id === 'slot') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden>
        <text x="2" y="22" fontSize="13" fontWeight="800" fill="#ffe082" fontFamily="Arial">777</text>
      </svg>
    );
  }
  if (id === 'games') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden>
        <rect x="6" y="6" width="20" height="20" rx="4" fill="#6a1b9a" />
        <circle cx="12" cy="12" r="2.4" fill="#fff" />
        <circle cx="20" cy="12" r="2.4" fill="#ffeb3b" />
        <circle cx="12" cy="20" r="2.4" fill="#ef5350" />
        <circle cx="20" cy="20" r="2.4" fill="#69f0ae" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <path fill="#81d4fa" d="M6 18c2-6 8-9 14-6 3 1.4 5 1 7-1-1 6-6 10-12 10-3 0-6-1-9-3z" />
      <circle cx="22" cy="13" r="1.2" fill="#0d47a1" />
    </svg>
  );
}

export default function CasinoHome() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [cat, setCat] = useState('hot');
  const { spinning, result, error, spin } = useDailySpin(() => refreshUser?.());
  const pack = LOBBIES[cat];
  const cash = (Number(user?.balance) || 0) + (Number(user?.bonus_balance) || 0);
  const name = user?.display_name || user?.username || 'Player';
  const ticker = useMemo(() => [...TICKER, ...TICKER], []);

  return (
    <div className="ch-home">
      <header className="ch-top">
        <button type="button" className="ch-brand" onClick={() => navigate('/home')}>
          <span className="ch-brand-mark" aria-hidden>♠</span>
          <span className="ch-brand-name">Ludo Sphere</span>
        </button>
        <div className="ch-top-actions">
          <button type="button" className="ch-wheel-btn" onClick={() => navigate('/rewards')} aria-label="Lucky wheel">
            <span className="ch-mini-wheel" aria-hidden />
            <span>Lucky wheel</span>
          </button>
          <button type="button" className="ch-round ch-round-gold" onClick={() => navigate('/rewards')} aria-label="Bonus">₹</button>
          <button type="button" className="ch-round ch-round-blue" onClick={() => navigate('/referral')} aria-label="Invite">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M21 4L3 11.2l7.2 2.2L12.6 21 21 4z" fill="currentColor" /></svg>
          </button>
          <button type="button" className="ch-round ch-round-blue" onClick={() => navigate('/rewards')} aria-label="Messages">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M3 6h18v12H3z" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
            <i>8</i>
          </button>
        </div>
      </header>

      <button type="button" className="ch-banner" onClick={() => navigate('/rewards')}>
        <img src="/home/home-banner.jpg" alt="7 days sign in" />
      </button>

      <div className="ch-ticker">
        <span className="ch-ticker-num">10</span>
        <span className="ch-speaker" aria-hidden>
          <svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" /><path d="M16 9c1.2.8 2 2.2 2 3s-.8 2.2-2 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </span>
        <div className="ch-ticker-window">
          <div className="ch-ticker-track">
            {ticker.map((line, index) => <span key={`${line}-${index}`}>{line}</span>)}
          </div>
        </div>
      </div>

      <section className="ch-player">
        <button type="button" className="ch-avatar" onClick={() => navigate('/profile')}>
          <img src={getAvatarSrc(user)} alt={getAvatarName(user)} />
          <span>VIP{vipLevel(user)}</span>
        </button>
        <div className="ch-player-copy">
          <strong>{name}</strong>
          <p>Cash: <b>₹{money(cash)}</b></p>
        </div>
        <button type="button" className="ch-cash" onClick={() => navigate('/wallet')}>
          <span className="is-in">+</span>
          Deposit
        </button>
        <button type="button" className="ch-cash" onClick={() => navigate('/wallet')}>
          <span className="is-out">₹</span>
          Withdraw
        </button>
      </section>

      <section className="ch-lobby">
        <nav className="ch-cats" aria-label="Game categories">
          {CATEGORIES.map((item) => (
            <button key={item.id} type="button" className={item.id === cat ? 'is-on' : ''} onClick={() => setCat(item.id)}>
              <CatIcon id={item.id} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="ch-stage">
          <div className="ch-logos">
            {pack.logos.map((logo) => (
              <button key={logo.name + logo.path} type="button" className={`ch-logo ch-logo-${logo.id}`} onClick={() => navigate(logo.path)}>
                <span className="ch-logo-face"><img src={LOGO_ART[logo.id]} alt="" /></span>
                <span>{logo.name}</span>
              </button>
            ))}
          </div>
          <div className="ch-posters">
            {pack.posters.map((poster) => (
              <button key={poster.caption + poster.title} type="button" className={`ch-poster ch-poster-${poster.art}`} onClick={() => navigate(poster.path)}>
                <span className="ch-poster-face"><img src={POSTER_ART[poster.art]} alt="" /></span>
                <span className="ch-poster-cap">{poster.caption}</span>
              </button>
            ))}
          </div>
          <aside className="ch-side">
            <button type="button" className="ch-promo" onClick={() => navigate('/rewards')}>
              <img src="/home/home-promo-vip.jpg" alt="VIP Card" />
            </button>
            <button type="button" className="ch-promo" onClick={() => navigate('/referral')}>
              <img src="/home/home-promo-earn.jpg" alt="Earn ₹50" />
            </button>
            <button type="button" className="ch-promo" onClick={spin} disabled={spinning}>
              <img src="/home/home-promo-daily.jpg" alt="Daily free" />
              {(spinning || result || error) && (
                <span className="ch-promo-status">{error || (spinning ? 'Spinning…' : `Won ₹${result.amount}`)}</span>
              )}
            </button>
          </aside>
        </div>
      </section>
    </div>
  );
}
