import { useState } from 'react';
import { getAvatarSrc } from '../data/kungFuPandaAvatars';

function Icon({ d, children }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      {d ? <path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /> : children}
    </svg>
  );
}

function Speaker() {
  return (
    <Icon>
      <path d="M4 10h3.2L11 6.5v11L7.2 14H4v-4z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M15 9.5a3.5 3.5 0 0 1 0 5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </Icon>
  );
}

function Note() {
  return (
    <Icon>
      <path d="M9 17.5a2.2 2.2 0 1 1-2.2-2.2c.4 0 .7.1 1 .2V7.2L19 5.2v8.1" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16.8" cy="15.2" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </Icon>
  );
}

function Plane() {
  return (
    <Icon d="M3 13.5 21 4.5 14.2 20l-2.6-6.2L3 13.5z" />
  );
}

function Star() {
  return <Icon d="m12 3.6 2.2 4.6 5 .7-3.6 3.5.9 5.1L12 15.2 7.5 17.5l.9-5.1L4.8 8.9l5-.7L12 3.6z" />;
}

function Clock() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 8v4.2l2.6 1.6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </Icon>
  );
}

function Limits() {
  return (
    <Icon>
      <rect x="4" y="5" width="16" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 15V9M12 15v-3M16 15V8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </Icon>
  );
}

function Help() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M9.5 9.4a2.5 2.5 0 1 1 3.2 2.4c-.7.3-1.2.9-1.2 1.6V14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12 17h.01" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </Icon>
  );
}

function Doc() {
  return (
    <Icon>
      <path d="M7 3.5h7l4 4V20.5H7v-17z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M14 3.5V8h4.2M9.5 12.5h5M9.5 16h5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </Icon>
  );
}

function Shield() {
  return <Icon d="M12 3.2 19 6v5.2c0 4-2.8 6.6-7 8.6-4.2-2-7-4.6-7-8.6V6l7-2.8z" />;
}

function List() {
  return <Icon d="M8 7h11M8 12h11M8 17h11M5 7h.01M5 12h.01M5 17h.01" />;
}

function Home() {
  return <Icon d="M4 11.2 12 4.5l8 6.7V20H4v-8.8z" />;
}

function Person() {
  return (
    <Icon>
      <circle cx="12" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M6.5 19.2c.8-2.6 2.8-4 5.5-4s4.7 1.4 5.5 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </Icon>
  );
}

function Back() {
  return <Icon d="M14.5 6.5 8.5 12l6 5.5" />;
}

function Row({ icon, label, onClick }) {
  return (
    <button type="button" className="av-menu-row" onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function SwitchRow({ icon, label, on, onClick }) {
  return (
    <button type="button" className="av-menu-row" role="switch" aria-checked={on} onClick={onClick}>
      {icon}
      <span>{label}</span>
      <i className={`av-menu-switch${on ? ' is-on' : ''}`} />
    </button>
  );
}

function money(n) {
  return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function AviatorMenu({
  user,
  game,
  soundOn,
  musicOn,
  animOn,
  onToggleSound,
  onToggleMusic,
  onToggleAnim,
  onChangeAvatar,
  onHome,
  onClose,
}) {
  const [view, setView] = useState('main');
  const name = user?.username || 'Guest';
  const minStake = game?.minStake ?? 10;
  const maxStake = game?.maxStake ?? 10000;
  const history = [];
  const seen = new Set();
  [...(game?.myBets || []), ...(game?.previousBets || [])].forEach((bet) => {
    if (!bet || seen.has(bet.id)) return;
    if (bet.username && bet.username !== name) return;
    seen.add(bet.id);
    history.push(bet);
  });

  let body = null;
  if (view === 'free') {
    body = <div className="av-menu-copy"><p>No free bets right now.</p></div>;
  } else if (view === 'history') {
    body = (
      <div className="av-menu-copy">
        {history.length === 0 && <p>No bets yet.</p>}
        {history.map((bet) => (
          <div className="av-menu-bet" key={bet.id}>
            <span>{money(bet.amount)} INR</span>
            <span>{bet.won ? `${Number(bet.cashedAt).toFixed(2)}x` : bet.won === false ? 'Lost' : 'Live'}</span>
          </div>
        ))}
      </div>
    );
  } else if (view === 'limits') {
    body = (
      <div className="av-menu-copy">
        <p>Minimum bet {money(minStake)} INR.</p>
        <p>Maximum bet {money(maxStake)} INR.</p>
        <p>Two bets can be placed in one round.</p>
      </div>
    );
  } else if (view === 'how') {
    body = (
      <div className="av-menu-copy">
        <p>Place a bet before the plane takes off.</p>
        <p>The multiplier climbs while it flies. Cash out before it flies away.</p>
        <p>If it flies away first, the bet is lost.</p>
      </div>
    );
  } else if (view === 'rules') {
    body = (
      <div className="av-menu-copy">
        <p>Betting closes when the round takes off.</p>
        <p>A cashed-out bet pays stake times the multiplier at that moment.</p>
        <p>Auto cash out, on the bet panel, closes the bet at the multiplier you set.</p>
      </div>
    );
  } else if (view === 'fair') {
    body = (
      <div className="av-menu-copy">
        <p>Fairness settings are not available on this table.</p>
      </div>
    );
  }

  return (
    <>
      <button type="button" className="av-menu-backdrop" aria-label="Close menu" onClick={onClose} />
      <div className="av-menu-panel" role="menu">
        {view === 'main' ? (
          <>
            <div className="av-menu-profile">
              <img src={getAvatarSrc(user)} alt="" />
              <strong>{name}</strong>
              <button type="button" className="av-menu-avatar-btn" onClick={onChangeAvatar}>
                <Person />
                Change Avatar
              </button>
            </div>
            <SwitchRow icon={<Speaker />} label="Sound" on={soundOn} onClick={onToggleSound} />
            <SwitchRow icon={<Note />} label="Music" on={musicOn} onClick={onToggleMusic} />
            <SwitchRow icon={<Plane />} label="Animation" on={animOn} onClick={onToggleAnim} />
            <div className="av-menu-gap" />
            <Row icon={<Star />} label="Free Bets" onClick={() => setView('free')} />
            <Row icon={<Clock />} label="My Bet History" onClick={() => setView('history')} />
            <Row icon={<Limits />} label="Game Limits" onClick={() => setView('limits')} />
            <Row icon={<Help />} label="How To Play" onClick={() => setView('how')} />
            <Row icon={<Doc />} label="Game Rules" onClick={() => setView('rules')} />
            <Row icon={<Shield />} label="Provably Fair Settings" onClick={() => setView('fair')} />
            <div className="av-menu-row">
              <List />
              <span>Game Room: Room #1</span>
            </div>
            <div className="av-menu-gap" />
            <button type="button" className="av-menu-row av-menu-home" onClick={onHome}>
              <Home />
              Home
            </button>
          </>
        ) : (
          <>
            <button type="button" className="av-menu-row" onClick={() => setView('main')}>
              <Back />
              <span>
                {view === 'free' && 'Free Bets'}
                {view === 'history' && 'My Bet History'}
                {view === 'limits' && 'Game Limits'}
                {view === 'how' && 'How To Play'}
                {view === 'rules' && 'Game Rules'}
                {view === 'fair' && 'Provably Fair Settings'}
              </span>
            </button>
            {body}
          </>
        )}
      </div>
    </>
  );
}
