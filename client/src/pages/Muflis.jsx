import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import SubPageShell from '../components/SubPageShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { getAvatarSrc } from '../data/kungFuPandaAvatars';
import { soundEngine } from '../audio/soundEngine';
import GameSoundToggle from '../components/GameSoundToggle';

const FALLBACK_VARIANTS = [
  { id: 'classic', name: 'Classic Mufliss', blurb: 'The weakest Teen Patti hand wins.', cards: 3 },
  { id: 'jokers', name: 'Mufliss Jokers', blurb: '2, 3 and 5 are jokers. Best hand wins.', cards: 3 },
  { id: 'lowest-count', name: 'Lowest Count', blurb: 'Lowest point total wins.', cards: 3 },
  { id: 'shop-easy', name: 'Shopping Easy', blurb: 'Draw one, throw one. Lowest total wins.', cards: 3 },
  { id: 'shop-normal', name: 'Shopping Normal', blurb: 'Swap one card, or skip. Lowest total wins.', cards: 3 },
  { id: 'lowest-card', name: 'Lowest Card', blurb: 'One card. Lowest rank wins. 2 is low, Ace is high.', cards: 1 },
  { id: 'jokers-3', name: 'Jokers-3', blurb: 'Your lowest card is a joker. Best hand wins.', cards: 3 },
  { id: 'jokers-4', name: 'Jokers-4', blurb: '4 cards. The 2 lowest are jokers. Best 3-card hand wins.', cards: 4 },
];

function rupee(amount) {
  const value = Number(amount) || 0;
  return value % 1 === 0 ? `₹${value}` : `₹${value.toFixed(2)}`;
}

function tableAmount(amount, real) {
  const value = Number(amount) || 0;
  if (!value) return '';
  const shown = value % 1 === 0 ? `${value}` : value.toFixed(2);
  return real ? `₹${shown}` : shown;
}

function DealLoading({ title }) {
  return (
    <div className="mf-load">
      <p>Teen Patti</p>
      <h2>{title || 'Mufliss'}</h2>
      <div className="mf-riffle" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className="mf-cardback" style={{ '--i': i }} />
        ))}
      </div>
      <strong>Dealing…</strong>
    </div>
  );
}

function ActIcon({ name }) {
  if (name === 'see') {
    return (
      <svg className="mf-act-icon" viewBox="0 0 32 32" aria-hidden>
        <path fill="currentColor" d="M16 6.2C9.1 6.2 3.5 10.6 1.2 16c2.3 5.4 7.9 9.8 14.8 9.8s12.5-4.4 14.8-9.8C28.5 10.6 22.9 6.2 16 6.2z" />
        <circle cx="16" cy="16" r="5.5" fill="#24160c" />
        <circle cx="16" cy="16" r="2.5" fill="currentColor" />
        <circle cx="17.8" cy="14.3" r="1" fill="#fff" />
      </svg>
    );
  }
  if (name === 'blind') {
    return (
      <svg className="mf-act-icon" viewBox="0 0 32 32" aria-hidden>
        <g transform="rotate(-14 11 17)">
          <rect x="3.5" y="7" width="12.5" height="17" rx="2" fill="#6e1830" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="9.7" cy="15.5" r="2.2" fill="currentColor" />
        </g>
        <g transform="rotate(12 21 16)">
          <rect x="15" y="5.5" width="12.5" height="17" rx="2" fill="#8d243c" stroke="currentColor" strokeWidth="1.3" />
          <path fill="currentColor" d="M21.2 11.4l1.15 2.3 1.15-2.3 1.25 2.3-1.15 2.2 1.15 2.3-1.25 2.2-1.15-2.3-1.15 2.3-1.25-2.2 1.15-2.3-1.15-2.2z" />
        </g>
      </svg>
    );
  }
  if (name === 'chaal') {
    return (
      <svg className="mf-act-icon" viewBox="0 0 32 32" aria-hidden>
        <defs>
          <linearGradient id="mf-coin-face" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff8dc" />
            <stop offset="0.42" stopColor="#f0c14b" />
            <stop offset="1" stopColor="#a87416" />
          </linearGradient>
          <linearGradient id="mf-coin-side" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e7b84a" />
            <stop offset="1" stopColor="#8d5e12" />
          </linearGradient>
        </defs>
        <ellipse cx="16" cy="24.2" rx="9.2" ry="3.1" fill="#5c3d10" />
        <ellipse cx="16" cy="21.4" rx="9.2" ry="3.1" fill="url(#mf-coin-side)" />
        <ellipse cx="16" cy="21.4" rx="9.2" ry="3.1" fill="none" stroke="#3a2414" strokeWidth="0.6" />
        <ellipse cx="16" cy="17.4" rx="9.2" ry="3.1" fill="url(#mf-coin-side)" />
        <ellipse cx="16" cy="17.4" rx="9.2" ry="3.1" fill="none" stroke="#3a2414" strokeWidth="0.6" />
        <ellipse cx="16" cy="13.2" rx="9.2" ry="3.2" fill="url(#mf-coin-face)" />
        <ellipse cx="16" cy="13.2" rx="9.2" ry="3.2" fill="none" stroke="#6b4712" strokeWidth="0.7" />
        <ellipse cx="16" cy="13.2" rx="6.1" ry="1.85" fill="none" stroke="#fff6d4" strokeWidth="0.7" opacity="0.9" />
        <circle cx="16" cy="13.2" r="1.05" fill="#7a5214" />
      </svg>
    );
  }
  if (name === 'show') {
    return (
      <svg className="mf-act-icon" viewBox="0 0 32 32" aria-hidden>
        <g transform="rotate(-16 11 17)">
          <rect x="2.2" y="6" width="13.2" height="18" rx="1.8" fill="#fffef8" stroke="#e6c36a" strokeWidth="1" />
          <path fill="#d32f2f" d="M9.3 13.1c-1.55 0-2.6 1.15-2.6 2.45 0 2.15 2.6 3.7 4.3 5.05 1.7-1.35 4.3-2.9 4.3-5.05 0-1.3-1.05-2.45-2.6-2.45-.7 0-1.25.35-1.7.95-.45-.6-1-.95-1.7-.95z" />
        </g>
        <g transform="rotate(13 21 16)">
          <rect x="15.4" y="4.6" width="13.2" height="18" rx="1.8" fill="#fffef8" stroke="#e6c36a" strokeWidth="1" />
          <path fill="#1a1a1a" d="M22 10.4c2.2 1.85 3.75 3.1 3.75 4.9 0 1.5-1.15 2.55-2.55 2.55-.4 0-.75-.08-1-.22.15.55.15 1.05.15 1.4h-1.35c0-.35 0-.85.15-1.4-.25.14-.6.22-1 .22-1.4 0-2.55-1.05-2.55-2.55 0-1.8 1.55-3.05 3.75-4.9z" />
        </g>
      </svg>
    );
  }
  return (
    <svg className="mf-act-icon" viewBox="0 0 32 32" aria-hidden>
      <path fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" d="M4.5 23.5c4.2-6.4 9.2-8.6 15.2-7.4" opacity="0.9" />
      <path fill="#fff" d="M17.6 14.2l3.6 1.2-2.6 2.5z" />
      <g transform="rotate(-16 14 17)">
        <rect x="7.2" y="7.2" width="12.4" height="16.6" rx="1.8" fill="#7a1830" stroke="#f0c14b" strokeWidth="1.1" />
        <rect x="8.5" y="8.5" width="9.8" height="14" rx="1.1" fill="none" stroke="#f0c14b" strokeWidth="0.6" opacity="0.75" />
        <circle cx="13.4" cy="15.5" r="2.1" fill="none" stroke="#f0c14b" strokeWidth="0.7" />
      </g>
    </svg>
  );
}

function CardFace({ card, selected, onClick, index = 0 }) {
  if (!card) return null;
  const style = { '--i': index };
  if (card.hidden) return <span className="mf-cardback" style={style} />;
  const className = `mf-card${card.red ? ' is-red' : ''}${selected ? ' is-on' : ''}`;
  if (!onClick) {
    return (
      <span className={className} style={style}>
        <strong>{card.rank}<em>{card.symbol}</em></strong>
        <b>{card.symbol}</b>
        <em>{card.symbol}</em>
      </span>
    );
  }
  return (
    <button type="button" className={className} style={style} onClick={onClick}>
      <strong>{card.rank}<em>{card.symbol}</em></strong>
      <b>{card.symbol}</b>
      <em>{card.symbol}</em>
    </button>
  );
}

export default function Muflis() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [config, setConfig] = useState(null);
  const [match, setMatch] = useState(null);
  const [variant, setVariant] = useState('classic');
  const [lobbyStep, setLobbyStep] = useState('pick');
  const [players, setPlayers] = useState(3);
  const [boot, setBoot] = useState(0);
  const [selected, setSelected] = useState('');
  const [seconds, setSeconds] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [opening, setOpening] = useState(false);
  const [motion, setMotion] = useState('');
  const runRef = useRef(null);
  const heardRef = useRef('');
  const dealtRef = useRef('');
  const seenRef = useRef(false);

  const apply = (data) => {
    if (!data) return null;
    if (data.match) setMatch(data.match);
    if (data.playableBalance != null) {
      setConfig((prev) => ({ ...(prev || {}), playableBalance: data.playableBalance }));
    }
    if (data.match?.phase === 'finished') refreshUser?.();
    return data.match || null;
  };

  const quiet = async (path, body) => {
    try {
      const data = await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
      return apply(data);
    } catch (err) {
      if (err.message && err.message !== 'Your turn') setError(err.message);
      return null;
    }
  };

  const run = async (path, body) => {
    setBusy(true);
    setError('');
    try {
      const data = await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
      return apply(data);
    } catch (err) {
      setError(err.message || 'Could not play that');
      return null;
    } finally {
      setBusy(false);
    }
  };
  runRef.current = quiet;

  useEffect(() => {
    api('/muflis/config')
      .then((data) => {
        setConfig(data);
        if (data.match) setMatch(data.match);
      })
      .catch((err) => setError(err.message || 'Could not load Mufliss'));
  }, []);

  useEffect(() => {
    if (match?.phase !== 'shuffle') return undefined;
    const timer = setTimeout(() => runRef.current?.('/muflis/ready'), 1600);
    return () => clearTimeout(timer);
  }, [match?.id, match?.phase]);

  useEffect(() => {
    if (match && match.phase !== 'shuffle') setOpening(false);
  }, [match?.id, match?.phase]);

  useEffect(() => {
    if (!match || match.turn == null || match.turn === 0) return undefined;
    if (match.phase !== 'shop' && match.phase !== 'bet') return undefined;
    const timer = setTimeout(() => runRef.current?.('/muflis/step'), 1100);
    return () => clearTimeout(timer);
  }, [match?.id, match?.phase, match?.turn, match?.log?.at(-1)]);

  useEffect(() => {
    if (!match?.yourTurn || match.turnLeftMs == null) {
      setSeconds(null);
      return undefined;
    }
    const ms = match.turnLeftMs;
    const started = Date.now();
    setSeconds(Math.ceil(ms / 1000));
    const timer = setInterval(() => {
      const left = ms - (Date.now() - started);
      setSeconds(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0) {
        clearInterval(timer);
        runRef.current?.('/muflis/timeout');
      }
    }, 250);
    return () => clearInterval(timer);
  }, [match?.id, match?.phase, match?.turn, match?.turnLeftMs, match?.yourTurn]);

  useEffect(() => {
    if (!match || match.phase === 'shuffle' || match.phase === 'finished') return undefined;
    if (dealtRef.current === match.id) return undefined;
    dealtRef.current = match.id;
    seenRef.current = Boolean(match.seen);
    setMotion('deal');
    const timer = setTimeout(() => setMotion(''), 760);
    return () => clearTimeout(timer);
  }, [match?.id, match?.phase, match?.seen]);

  useEffect(() => {
    const seen = Boolean(match?.seen);
    if (seen && !seenRef.current && dealtRef.current === match?.id) {
      seenRef.current = true;
      setMotion('flip');
      const timer = setTimeout(() => setMotion(''), 680);
      return () => clearTimeout(timer);
    }
    seenRef.current = seen;
    return undefined;
  }, [match?.id, match?.seen]);

  useEffect(() => {
    if (!match) return;
    const line = match.log?.at(-1) || '';
    const stamp = `${match.id}:${match.phase}:${match.result?.youWon ? 1 : 0}:${line}`;
    if (heardRef.current === stamp) return;
    const prev = heardRef.current;
    heardRef.current = stamp;
    if (match.phase === 'shuffle' && !prev.startsWith(`${match.id}:shuffle`)) {
      soundEngine.play('cardShuffle');
      return;
    }
    if (match.phase === 'finished' && !prev.includes(':finished')) {
      soundEngine.play(match.result?.youWon ? 'win' : 'lose');
      return;
    }
    if (prev && line && !prev.endsWith(line)) soundEngine.play('cardPlace', { volume: 0.5 });
  }, [match]);

  const variants = config?.variants?.length ? config.variants : FALLBACK_VARIANTS;
  const picked = variants.find((item) => item.id === variant) || variants[0];
  const you = match?.players?.find((player) => player.isYou);
  const opponents = match?.players?.filter((player) => !player.isYou) || [];
  const inGame = Boolean(match);
  const choosing = Boolean(match && (match.canDiscard || match.canShop));

  const toggle = (id) => {
    if (!choosing) return;
    soundEngine.play('cardTap');
    setSelected((prev) => (prev === id ? '' : id));
  };

  const act = async (action, cardId) => {
    soundEngine.unlock();
    const next = await run('/muflis/act', { action, cardId });
    if (next) soundEngine.play('cardPlace');
    setSelected('');
  };

  const loading = opening || match?.phase === 'shuffle';
  const table = (match || opening) && createPortal(
    <div className={`mf-live${motion ? ` is-${motion}` : ''}`} onPointerDown={() => soundEngine.unlock()}>
      {loading ? (
        <DealLoading title={match?.variantName || picked?.name} />
      ) : (
      <>
      <header className="mf-bar">
        <button type="button" className="mf-back" onClick={() => (match.phase === 'finished' ? setMatch(null) : setLeaveAsk(true))} aria-label="Leave table">←</button>
        <div className="mf-title">
          <strong>{match.variantName}</strong>
          <span key={match.prompt}>{match.prompt}</span>
        </div>
        <div className="mf-pot-pill">
          <small>{match.boot > 0 ? 'Pot' : 'Chips'}</small>
          <b>{tableAmount(match.pot, match.boot > 0)}</b>
        </div>
        {seconds != null && <span className={`mf-timer${seconds <= 5 ? ' is-low' : ''}`}>{seconds}s</span>}
        <GameSoundToggle />
      </header>

      {error && <p className="mf-error">{error}</p>}

      <div className="mf-stage">
        <div className="mf-felt">
          <div className={`mf-seats is-${opponents.length}`}>
            {opponents.map((player, seatIndex) => (
              <div key={player.seat} className={`mf-seat${player.isTurn ? ' is-turn' : ''}${player.packed ? ' is-out' : ''}`} style={{ '--i': seatIndex }}>
                <div className="mf-seat-plate">
                  <span className="mf-avatar">
                    <img src={getAvatarSrc({ avatar_url: player.avatarUrl })} alt="" />
                    {player.isDealer && <i>D</i>}
                  </span>
                  <div className="mf-seat-meta">
                    <strong>{player.name}</strong>
                    <span className={player.packed ? 'is-pack' : player.seen ? 'is-seen' : 'is-blind'}>
                      {player.packed ? 'Pack' : player.seen ? 'Seen' : 'Blind'}
                    </span>
                  </div>
                </div>
                <div className="mf-mini">
                  {player.hand.map((card, index) => <CardFace key={card.id} card={card} index={seatIndex * 3 + index} />)}
                </div>
              </div>
            ))}
          </div>
          <div className="mf-center">
            {match.phase === 'shuffle' ? <span className="mf-cardback mf-deck" /> : (
              <div className="mf-chip">
                <small>{match.boot > 0 ? 'POT' : 'PRACTICE'}</small>
                <strong key={match.pot}>{tableAmount(match.pot, match.boot > 0)}</strong>
                <em>
                  <span>Blind {tableAmount(match.blind, match.boot > 0)}</span>
                  <span>Chaal {tableAmount(match.chaal, match.boot > 0)}</span>
                </em>
              </div>
            )}
            <p key={match.log?.[match.log.length - 1] || ''}>{match.log?.[match.log.length - 1] || ''}</p>
          </div>
        </div>
      </div>

      {match.phase !== 'finished' && <div className="mf-you">
        <span>
          {you?.name || 'You'}
          {you?.isDealer ? ' · D' : ''}
          {' · '}
          {you?.packed ? 'Packed' : (match.yourLabel || 'Blind')}
        </span>
        {match.yourLabel && <em className="mf-hint">{match.lowWins ? 'Lowest hand wins' : 'Best hand wins'}</em>}
        <div className="mf-hand">
          {(you?.hand || []).map((card, index) => (
            <CardFace
              key={card.id}
              card={card}
              index={index}
              selected={selected === card.id}
              onClick={choosing && !card.hidden ? () => toggle(card.id) : undefined}
            />
          ))}
        </div>
      </div>}

      {match.phase !== 'finished' && match.phase !== 'shuffle' && (
        <div className="mf-actions">
          {match.canSee && (
            <button type="button" className="is-see" disabled={busy} onClick={() => act('see')}>
              <ActIcon name="see" />
              <b>See</b>
            </button>
          )}
          {match.canBlind && (
            <button type="button" className="is-blind" disabled={busy} onClick={() => act('blind')}>
              <ActIcon name="blind" />
              <span className="mf-act-copy">
                <b>Blind</b>
                {match.blind ? <small>{tableAmount(match.blind, match.boot > 0)}</small> : null}
              </span>
            </button>
          )}
          {match.canChaal && (
            <button type="button" className="is-chaal" disabled={busy} onClick={() => act('chaal')}>
              <ActIcon name="chaal" />
              <span className="mf-act-copy">
                <b>Chaal</b>
                {match.chaal ? <small>{tableAmount(match.chaal, match.boot > 0)}</small> : null}
              </span>
            </button>
          )}
          {match.canSideshow && (
            <button type="button" className="is-show" disabled={busy} onClick={() => act('sideshow')}>
              <ActIcon name="show" />
              <span className="mf-act-copy">
                <b>Side</b>
                {match.chaal ? <small>{tableAmount(match.chaal, match.boot > 0)}</small> : null}
              </span>
            </button>
          )}
          {match.canAccept && (
            <button type="button" className="is-show" disabled={busy} onClick={() => act('accept')}>
              <b>Accept</b>
            </button>
          )}
          {match.canDeny && (
            <button type="button" className="is-pack" disabled={busy} onClick={() => act('deny')}>
              <b>Deny</b>
            </button>
          )}
          {match.canShow && (
            <button type="button" className="is-show" disabled={busy} onClick={() => act('show')}>
              <ActIcon name="show" />
              <b>Show</b>
            </button>
          )}
          {match.canPack && (
            <button type="button" className="is-pack" disabled={busy} onClick={() => act('pack')}>
              <ActIcon name="pack" />
              <b>Pack</b>
            </button>
          )}
          {match.canDiscard && <button type="button" className="is-bet" disabled={busy || !selected} onClick={() => act('discard', selected)}>Throw</button>}
          {match.canShop && <button type="button" className="is-bet" disabled={busy || !selected} onClick={() => act('shop', selected)}>{match.boot ? `Swap ${rupee(match.boot)}` : 'Swap'}</button>}
          {match.canSkip && <button type="button" disabled={busy} onClick={() => act('skip')}>Skip</button>}
        </div>
      )}

      {match.phase === 'finished' && match.result && (
        <div className="mf-result">
          <div className={`mf-result-card mf-score${match.result.youWon ? ' is-won' : ''}`}>
            <header className="mf-result-head">
              <div>
                <h2>
                  {match.result.split && match.result.youWon
                    ? 'Pot split'
                    : match.result.youWon
                      ? 'You won'
                      : 'Hand over'}
                </h2>
                <p>{match.lowWins ? 'Lowest hand wins' : 'Best hand wins'}</p>
              </div>
              <div className="mf-result-pot">
                <small>{match.boot > 0 ? 'POT' : 'PRACTICE'}</small>
                <strong>{tableAmount(match.pot, match.boot > 0) || '0'}</strong>
                <em>
                  {match.boot > 0
                    ? (match.result.youWon ? `${rupee(match.result.payout)} added` : `${rupee(match.result.staked)} stayed`)
                    : 'Free hand'}
                </em>
              </div>
            </header>
            <ul className={`mf-result-hands is-${match.result.rows.length}${match.result.rows.some((row) => row.hand.length > 3) ? ' is-wide' : ''}`}>
              {match.result.rows.map((row) => (
                <li key={row.seat} className={`${row.winner ? 'is-win' : ''}${row.packed ? ' is-out' : ''}`}>
                  <span>{row.isYou ? 'You' : row.name}</span>
                  {row.hand.length > 0 ? (
                    <div className="mf-show">
                      {row.hand.map((card) => <CardFace key={card.id} card={card} />)}
                    </div>
                  ) : (
                    <em>Packed</em>
                  )}
                  <strong>{row.label}</strong>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="mf-go"
              disabled={busy}
              onClick={async () => {
                const count = match.players?.length || players;
                const stake = Number.isFinite(Number(match.boot)) ? Number(match.boot) : boot;
                const kind = match.variant || variant;
                setPlayers(count);
                setBoot(stake);
                setVariant(kind);
                setOpening(true);
                const next = await run('/muflis/start', { variant: kind, boot: stake, players: count });
                if (!next) setOpening(false);
              }}
            >
              {busy ? 'Dealing…' : 'New table'}
            </button>
          </div>
        </div>
      )}

      {leaveAsk && match.phase !== 'finished' && (
        <div className="mf-result">
          <div className="mf-result-card">
            <h2>Leave this table?</h2>
            <p>{match.boot > 0 ? 'Boot already in the pot stays there.' : 'You will leave this hand.'}</p>
            <div className="mf-leave-actions">
              <button type="button" onClick={() => setLeaveAsk(false)}>Stay</button>
              <button
                type="button"
                className="is-pack"
                disabled={busy}
                onClick={async () => {
                  const data = await run('/muflis/leave');
                  if (data) navigate(-1);
                }}
              >
                Exit
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>,
    document.body,
  );

  return (
    <SubPageShell
      d1
      title="Mufliss"
      className="page-muflis"
      onBack={() => {
        if (inGame) setLeaveAsk(true);
        else if (lobbyStep === 'setup') setLobbyStep('pick');
        else navigate(-1);
      }}
      end={<GameSoundToggle />}
    >
      <div className="mf-shell" onPointerDown={() => soundEngine.unlock()}>
        {error && !match && <p className="mf-error">{error}</p>}
        {!match && !opening && lobbyStep === 'pick' && (
          <section className="mf-lobby">
            <div className="mf-pick">
              <div className="mf-pick-head"><span>Variation</span></div>
              <div className="mf-variants" role="listbox" aria-label="Variation">
                {variants.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.play('uiTap');
                      setVariant(item.id);
                      setLobbyStep('setup');
                    }}
                  >
                    <span className="mf-var-mark" data-cards={item.cards} aria-hidden>
                      {Array.from({ length: item.cards }, (_, index) => <i key={index} />)}
                    </span>
                    <span className="mf-var-copy">
                      <b>{item.name}</b>
                      <small>{item.blurb}</small>
                    </span>
                    <span className={`mf-var-count${item.cards === 3 ? '' : ' is-special'}`}>
                      {item.cards}
                      <em>{item.cards === 1 ? 'card' : 'cards'}</em>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
        {!match && !opening && lobbyStep === 'setup' && (
          <section className="mf-lobby mf-setup">
            <div className="mf-setup-card">
              <span className="mf-var-mark" data-cards={picked?.cards || 3} aria-hidden>
                {Array.from({ length: picked?.cards || 3 }, (_, index) => <i key={index} />)}
              </span>
              <span className="mf-var-copy">
                <small>Teen Patti</small>
                <b>{picked?.name}</b>
                <em>{picked?.blurb}</em>
              </span>
              <span className={`mf-var-count${picked?.cards === 3 ? '' : ' is-special'}`}>
                {picked?.cards || 3}
                <em>{picked?.cards === 1 ? 'card' : 'cards'}</em>
              </span>
            </div>
            <div className="mf-pick">
              <div className="mf-pick-head"><span>Players</span><strong>{players}</strong></div>
              <div className="mf-counts">
                {(config?.playerOptions || [2, 3, 4, 5, 6]).map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={count === players ? 'is-on' : ''}
                    onClick={() => {
                      soundEngine.play('uiTap');
                      setPlayers(count);
                    }}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>
            <div className="mf-pick">
              <div className="mf-pick-head">
                <span>Boot</span>
                <strong>{boot === 0 ? 'Practice' : rupee(boot)}</strong>
              </div>
              <button
                type="button"
                className={`mf-boot-free${boot === 0 ? ' is-on' : ''}`}
                onClick={() => {
                  soundEngine.play('uiTap');
                  setBoot(0);
                }}
              >
                Free
              </button>
              <div className="mf-boots">
                {(config?.bootOptions || [0, 10, 25, 50, 100, 250, 500]).filter((value) => value > 0).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={value === boot ? 'is-on' : ''}
                    onClick={() => {
                      soundEngine.play('uiTap');
                      setBoot(value);
                    }}
                  >
                    {rupee(value)}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="mf-go"
              disabled={busy || !config}
              onClick={async () => {
                setOpening(true);
                const next = await run('/muflis/start', { variant, boot, players });
                if (!next) setOpening(false);
              }}
            >
              {busy ? 'Dealing…' : boot === 0 ? 'Lets Play' : `Deal · boot ${rupee(boot)}`}
            </button>
          </section>
        )}
        {table}
      </div>
    </SubPageShell>
  );
}
