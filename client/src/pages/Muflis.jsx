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
  if (name === 'show') {
    return (
      <svg className="mf-act-icon" viewBox="0 0 32 32" aria-hidden>
        <g transform="rotate(-16 11 17)">
          <rect x="2.8" y="6.5" width="13" height="18" rx="2" fill="#fff" stroke="#163224" strokeWidth="1.1" />
          <path fill="#d32f2f" d="M9.3 13.1c-1.55 0-2.6 1.15-2.6 2.45 0 2.15 2.6 3.7 4.3 5.05 1.7-1.35 4.3-2.9 4.3-5.05 0-1.3-1.05-2.45-2.6-2.45-.7 0-1.25.35-1.7.95-.45-.6-1-.95-1.7-.95z" />
        </g>
        <g transform="rotate(14 21 16)">
          <rect x="15.2" y="5" width="13" height="18" rx="2" fill="#fff" stroke="#163224" strokeWidth="1.1" />
          <path fill="#1a1a1a" d="M21.7 11.1c2.15 1.9 3.7 3.15 3.7 5 0 1.45-1.15 2.5-2.55 2.5-.4 0-.7-.08-.95-.2.15.55.15 1 .15 1.35h-1.4c0-.35 0-.8.15-1.35-.25.12-.55.2-.95.2-1.4 0-2.55-1.05-2.55-2.5 0-1.85 1.55-3.1 3.7-5z" />
        </g>
      </svg>
    );
  }
  return (
    <svg className="mf-act-icon" viewBox="0 0 32 32" aria-hidden>
      <path fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" d="M5 22c3.2-6.2 7.4-9.2 13.2-9.6" opacity="0.8" />
      <path fill="currentColor" d="M16.2 10.6l3.4-.4-1.6 3z" />
      <g transform="rotate(-18 13 19)">
        <rect x="5.5" y="10" width="12.5" height="17" rx="2" fill="#fff" stroke="currentColor" strokeWidth="1.2" />
        <path fill="#c62828" d="M11.8 15.4c-1.4 0-2.3 1-2.3 2.15 0 1.9 2.3 3.2 3.8 4.4 1.5-1.2 3.8-2.5 3.8-4.4 0-1.15-.9-2.15-2.3-2.15-.6 0-1.1.3-1.5.8-.4-.5-.9-.8-1.5-.8z" />
      </g>
    </svg>
  );
}

function CardFace({ card, selected, onClick }) {
  if (!card) return null;
  if (card.hidden) return <span className="mf-cardback" />;
  const className = `mf-card${card.red ? ' is-red' : ''}${selected ? ' is-on' : ''}`;
  if (!onClick) {
    return (
      <span className={className}>
        <strong>{card.rank}</strong>
        <em>{card.symbol}</em>
      </span>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick}>
      <strong>{card.rank}</strong>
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
  const runRef = useRef(null);
  const heardRef = useRef('');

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
    const timer = setTimeout(() => runRef.current?.('/muflis/step'), 720);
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
    <div className="mf-live" onPointerDown={() => soundEngine.unlock()}>
      {loading ? (
        <DealLoading title={match?.variantName || picked?.name} />
      ) : (
      <>
      <header className="mf-bar">
        <button type="button" className="mf-back" onClick={() => (match.phase === 'finished' ? setMatch(null) : setLeaveAsk(true))} aria-label="Leave table">←</button>
        <div className="mf-title">
          <strong>{match.variantName}</strong>
          <span>{match.prompt}</span>
        </div>
        <div className="mf-pot-pill">
          <small>Pot</small>
          <b>{rupee(match.pot)}</b>
        </div>
        {seconds != null && <span className={`mf-timer${seconds <= 5 ? ' is-low' : ''}`}>{seconds}s</span>}
        <GameSoundToggle />
      </header>

      {error && <p className="mf-error">{error}</p>}

      <div className="mf-stage">
        <div className="mf-felt">
          <div className="mf-seats">
            {opponents.map((player) => (
              <div key={player.seat} className={`mf-seat${player.isTurn ? ' is-turn' : ''}${player.packed ? ' is-out' : ''}`}>
                <img src={getAvatarSrc({ avatar_url: player.avatarUrl })} alt="" />
                <strong>{player.name}</strong>
                <span>{player.packed ? 'Pack' : player.seen ? 'Seen' : 'Blind'}</span>
                <div className="mf-mini">
                  {player.hand.map((card) => <CardFace key={card.id} card={card} />)}
                </div>
              </div>
            ))}
          </div>
          <div className="mf-center">
            {match.phase === 'shuffle' ? <span className="mf-cardback mf-deck" /> : null}
            <small>POT</small>
            <strong>{rupee(match.pot)}</strong>
            <em>{match.boot > 0 ? `Blind ${rupee(match.blind)} · Chaal ${rupee(match.chaal)}` : 'Practice'}</em>
            <p>{match.log?.[match.log.length - 1] || ''}</p>
          </div>
        </div>
      </div>

      {match.phase !== 'finished' && <div className="mf-you">
        <span>{you?.name || 'You'} · {you?.packed ? 'Packed' : you?.seen || match.phase === 'shop' ? 'Seen' : 'Blind'}</span>
        <div className="mf-hand">
          {(you?.hand || []).map((card) => (
            <CardFace
              key={card.id}
              card={card}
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
                {match.blind ? <small>{rupee(match.blind)}</small> : null}
              </span>
            </button>
          )}
          {match.canChaal && (
            <button type="button" className="is-chaal" disabled={busy} onClick={() => act('chaal')}>
              <span className="mf-act-copy">
                <b>Chaal</b>
                {match.chaal ? <small>{rupee(match.chaal)}</small> : null}
              </span>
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
          <div className="mf-result-card">
            <h2>
              {match.result.split && match.result.youWon
                ? 'Pot split'
                : match.result.youWon
                  ? 'You won'
                  : 'Hand over'}
            </h2>
            <p>
              {match.boot > 0
                ? (match.result.youWon ? `${rupee(match.result.payout)} added` : `${rupee(match.result.staked)} in the pot`)
                : 'Practice hand'}
            </p>
            <ul>
              {match.result.rows.map((row) => (
                <li key={row.seat} className={row.winner ? 'is-win' : ''}>
                  <span>{row.isYou ? 'You' : row.name}</span>
                  <div className="mf-mini">
                    {row.hand.map((card) => <CardFace key={card.id} card={card} />)}
                  </div>
                  <strong>{row.label}</strong>
                </li>
              ))}
            </ul>
            <button type="button" className="mf-go" onClick={() => { setMatch(null); setError(''); }}>New table</button>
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
