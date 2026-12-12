import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import SubPageShell from '../components/SubPageShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { getAvatarSrc } from '../data/kungFuPandaAvatars';
import { soundEngine } from '../audio/soundEngine';
import GameSoundToggle from '../components/GameSoundToggle';

const PLAYERS = [2, 3, 4, 5, 6];
const BUYS = [0, 10, 25, 50, 100, 250, 500];
const STREET = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' };

function chips(amount, practice) {
  const value = Number(amount) || 0;
  const shown = value % 1 === 0 ? `${value}` : value.toFixed(2);
  return practice ? shown : `₹${shown}`;
}

function CardFace({ card, faceUp, flyDelay = 0, flipDelay = 0, plain = false }) {
  return (
    <span className="pk-fly" style={flyDelay ? { animationDelay: `${flyDelay}ms` } : undefined}>
      <span className={`pk-flipper${faceUp ? ' is-up' : ''}`} style={flipDelay ? { animationDelay: `${flipDelay}ms` } : undefined}>
        <span className="pk-card pk-back" />
        <span className={`pk-card pk-front${card?.red ? ' is-red' : ''}${plain ? ' is-plain' : ''}`}>
          {card && (
            <>
              <span className="pk-corner"><strong>{card.label}</strong><em>{card.symbol}</em></span>
              {!plain && <em className="pk-pip">{card.symbol}</em>}
              {!plain && <span className="pk-corner is-foot"><strong>{card.label}</strong><em>{card.symbol}</em></span>}
            </>
          )}
        </span>
      </span>
    </span>
  );
}

function localBox(el, root) {
  if (!el || !root) return null;
  const rect = el.getBoundingClientRect();
  const w = el.offsetWidth || rect.width;
  const h = el.offsetHeight || rect.height;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const style = getComputedStyle(root);
  const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
  if (matrix.isIdentity) {
    const rootRect = root.getBoundingClientRect();
    return { x: cx - rootRect.left, y: cy - rootRect.top, w, h };
  }
  const origin = style.transformOrigin.split(' ');
  const ox = parseFloat(origin[0]) || 0;
  const oy = parseFloat(origin[1]) || 0;
  const point = matrix.inverse().transformPoint(new DOMPoint(cx - (root.offsetLeft + ox), cy - (root.offsetTop + oy)));
  return { x: point.x + ox, y: point.y + oy, w, h };
}

const POT_SPOTS = [
  [0, 20], [16, 22], [32, 20], [48, 22],
  [8, 10], [24, 8], [40, 10],
  [16, 0], [34, 2],
  [4, 14], [44, 12], [26, 16],
];

function collectionCount(pot, bb) {
  const piles = Math.ceil((Number(pot) || 0) / Math.max(1, bb || 5));
  return Math.min(POT_SPOTS.length, Math.max(8, piles + 6));
}

function ChipStack({ amount, bb }) {
  if (!amount) return null;
  const count = Math.min(5, Math.max(1, Math.ceil(amount / Math.max(1, bb || 5))));
  return (
    <span className="pk-chips" key={amount}>
      {Array.from({ length: count }, (_, index) => <i key={index} className="pk-chip" style={{ animationDelay: `${index * 50}ms` }} />)}
    </span>
  );
}

export default function Poker() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [match, setMatch] = useState(null);
  const [players, setPlayers] = useState(2);
  const [buyIn, setBuyIn] = useState(0);
  const [seconds, setSeconds] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [opening, setOpening] = useState(false);
  const [handId, setHandId] = useState(null);
  const [dealing, setDealing] = useState(false);
  const [holesUp, setHolesUp] = useState(false);
  const [stamp, setStamp] = useState('');
  const [potPop, setPotPop] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [raising, setRaising] = useState(false);
  const [raiseTo, setRaiseTo] = useState(0);
  const runRef = useRef(null);
  const potRef = useRef(0);
  const streetRef = useRef('');
  const betsRef = useRef({ seen: false });
  const liveRef = useRef(null);
  const potNode = useRef(null);
  const youNode = useRef(null);
  const seatNodes = useRef(new Map());
  const [flights, setFlights] = useState([]);

  if (match && match.id !== handId) {
    potRef.current = match.pot;
    streetRef.current = `${match.id}:${match.street}`;
    betsRef.current = { seen: false };
    setFlights([]);
    setHandId(match.id);
    setHolesUp(false);
    setDealing(true);
    setShowResult(false);
    setRaising(false);
    setStamp('');
  }

  const apply = (data) => {
    if (!data) return null;
    if (data.match) setMatch(data.match);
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
    api('/poker/config')
      .then((data) => { if (data.match) setMatch(data.match); })
      .catch((err) => setError(err.message || 'Could not load Hold\'em'));
  }, []);

  useEffect(() => {
    if (match) setOpening(false);
  }, [match?.id]);

  useLayoutEffect(() => {
    if (!match || dealing || !liveRef.current || !potNode.current) return undefined;
    const root = liveRef.current;
    const pot = localBox(potNode.current, root);
    if (!pot) return undefined;
    const prev = betsRef.current;
    const added = [];
    match.players.forEach((player) => {
      const after = player.bet || 0;
      const before = prev[player.seat] ?? 0;
      const threw = prev.seen ? after > before + 0.01 : after > 0;
      if (!threw) return;
      const node = player.seat === 0 ? youNode.current : seatNodes.current.get(player.seat);
      const from = localBox(node, root);
      if (!from) return;
      added.push({
        id: `${match.id}-${player.seat}-${after}-${Date.now()}`,
        x0: from.x - 14,
        y0: from.y - 14,
        x1: pot.x - 14,
        y1: pot.y - 10,
      });
    });
    const next = { seen: true };
    match.players.forEach((player) => { next[player.seat] = player.bet || 0; });
    betsRef.current = next;
    if (!added.length) return undefined;
    setFlights((list) => [...list, ...added]);
    return undefined;
  }, [match, dealing]);

  useEffect(() => {
    if (!match) return undefined;
    const up = setTimeout(() => setHolesUp(true), 980);
    const done = setTimeout(() => setDealing(false), 2100);
    return () => {
      clearTimeout(up);
      clearTimeout(done);
    };
  }, [match?.id]);

  useEffect(() => {
    if (!match) return undefined;
    const previous = streetRef.current;
    const next = `${match.id}:${match.street}`;
    streetRef.current = next;
    if (previous && previous.startsWith(`${match.id}:`) && previous !== next && match.street !== 'preflop') {
      setStamp(STREET[match.street].toUpperCase());
      soundEngine.play('cardPlace', { volume: 0.45 });
      const timer = setTimeout(() => setStamp(''), 980);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [match?.id, match?.street]);

  useEffect(() => {
    if (!match) return undefined;
    if (potRef.current !== match.pot) {
      const changed = potRef.current > 0;
      potRef.current = match.pot;
      if (!changed) return undefined;
      setPotPop(true);
      const timer = setTimeout(() => setPotPop(false), 520);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [match?.id, match?.pot]);

  useEffect(() => {
    if (match?.phase !== 'finished') {
      setShowResult(false);
      return undefined;
    }
    const timer = setTimeout(() => setShowResult(true), 1200);
    return () => clearTimeout(timer);
  }, [match?.id, match?.phase]);

  useEffect(() => {
    if (dealing || !match || match.turn == null || match.turn === 0 || match.phase !== 'bet') return undefined;
    const timer = setTimeout(() => runRef.current?.('/poker/step'), 900);
    return () => clearTimeout(timer);
  }, [dealing, match?.id, match?.phase, match?.turn, match?.street, match?.log?.at(-1)]);

  useEffect(() => {
    if (!match || !match.yourTurn || match.turnLeftMs == null || dealing) {
      setSeconds(null);
      return undefined;
    }
    const started = Date.now();
    const ms = match.turnLeftMs;
    setSeconds(Math.ceil(ms / 1000));
    const timer = setInterval(() => {
      const left = ms - (Date.now() - started);
      setSeconds(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0) {
        clearInterval(timer);
        runRef.current?.('/poker/timeout');
      }
    }, 250);
    return () => clearInterval(timer);
  }, [dealing, match?.id, match?.turn, match?.turnLeftMs, match?.yourTurn]);

  useEffect(() => {
    setRaising(false);
  }, [match?.id, match?.turn, match?.street]);

  useEffect(() => {
    if (match?.phase !== 'finished' || !match.result) return;
    soundEngine.play(match.result.youWon ? 'win' : 'lose');
  }, [match?.id, match?.phase, match?.result?.youWon]);

  const act = async (action, amount) => {
    soundEngine.unlock();
    setRaising(false);
    const next = await run('/poker/act', amount == null ? { action } : { action, amount });
    if (next) soundEngine.play(action === 'fold' ? 'uiTap' : 'cardPlace', { volume: 0.5 });
  };

  const inGame = match && match.phase !== 'finished';
  const practice = !match?.buyIn;
  const opponents = match?.players?.filter((player) => !player.isYou) || [];
  const you = match?.players?.find((player) => player.isYou);
  const turnName = opponents.find((player) => player.isTurn)?.name;
  const prompt = !match
    ? ''
    : dealing
      ? 'Dealing'
      : match.phase === 'finished'
        ? (showResult ? 'Hand over' : 'Showdown')
        : match.yourTurn
          ? 'Your turn'
          : turnName
            ? `${turnName}'s turn`
            : (STREET[match.street] || 'Hold\'em');
  const maxTo = match ? Math.round((match.yourStack + match.yourBet) * 100) / 100 : 0;
  const minTo = match?.minRaiseTo || 0;
  const potTo = Math.min(maxTo, Math.max(minTo, Math.round((match?.pot || 0) + (match?.callAmount || 0))));
  const halfTo = Math.min(maxTo, Math.max(minTo, Math.round((minTo + potTo) / 2)));
  const raiseValue = Math.min(maxTo, Math.max(minTo, raiseTo || minTo));
  const raiseFill = maxTo > minTo ? Math.round(((raiseValue - minTo) / (maxTo - minTo)) * 100) : 0;
  const matchedPreset = [['min', minTo], ['half', halfTo], ['pot', potTo], ['max', maxTo]].find(([, amount]) => Math.abs(raiseValue - amount) < 0.51)?.[0] || '';
  const wonSeats = new Set((match?.result?.rows || []).filter((row) => row.change > 0).map((row) => row.seat));
  const timerPct = seconds == null ? 1 : Math.max(0, Math.min(1, seconds / 20));

  const table = (opening || match) && createPortal(
    <div ref={liveRef} className={`pk-live${dealing ? ' is-deal' : ''}${match?.phase === 'finished' ? ' is-show' : ''}`} onPointerDown={() => soundEngine.unlock()}>
      {!match ? (
        <div className="pk-load"><h2>Hold&apos;em</h2><strong>Shuffling…</strong></div>
      ) : (
        <>
          <header className="pk-bar">
            <button type="button" className="pk-exit" aria-label="Leave table" onClick={() => (match.phase === 'finished' ? (setMatch(null), setError('')) : setLeaveAsk(true))}>Leave</button>
            <div className="pk-title">
              <strong>Texas Hold&apos;em</strong>
              <span>{prompt}</span>
            </div>
            <span className="pk-pill">{STREET[match.street]}</span>
            <span className="pk-pill">{practice ? 'Free' : chips(match.buyIn, false)}</span>
            {seconds != null && <span className={`pk-pill${seconds <= 8 ? ' is-low' : ''}`}>{seconds}s</span>}
            <GameSoundToggle />
          </header>
          {error && <p className="pk-error">{error}</p>}
          <div className="pk-stage">
            <div className="pk-table">
            <div className="pk-felt">
              {dealing && (
                <div className="pk-mix" aria-hidden>
                  {Array.from({ length: 8 }, (_, index) => <span key={index} className="pk-card pk-back" style={{ '--i': index }} />)}
                </div>
              )}
              {stamp && (
                <>
                  <span className="pk-burn pk-card pk-back" aria-hidden />
                  <div className="pk-stamp">{stamp}</div>
                </>
              )}
              <div className={`pk-seats is-${opponents.length}`}>
                {opponents.map((player) => (
                  <div
                    key={player.seat}
                    ref={(node) => { if (node) seatNodes.current.set(player.seat, node); }}
                    className={`pk-seat${player.isTurn ? ' is-turn' : ''}${player.folded ? ' is-out' : ''}${player.allIn ? ' is-allin' : ''}${wonSeats.has(player.seat) ? ' is-win' : ''}`}
                  >
                    <div className="pk-plate">
                      <span className="pk-avatar">
                        <img src={getAvatarSrc({ avatar_url: player.avatarUrl })} alt="" />
                        {player.isButton && <i>D</i>}
                      </span>
                      <span className="pk-meta">
                        <strong>{player.name}</strong>
                        <em>{player.folded ? 'Fold' : player.allIn ? 'All in' : chips(player.stack, practice)}</em>
                      </span>
                    </div>
                    <div className="pk-holes">
                      {(player.hole || [null, null]).map((card, index) => (
                        <CardFace key={`${player.seat}-${index}`} card={card} faceUp={Boolean(player.hole)} plain />
                      ))}
                    </div>
                    <ChipStack amount={player.bet} bb={match.bb} />
                  </div>
                ))}
              </div>
              <div className="pk-board">
                <div ref={potNode} className={`pk-pot${potPop ? ' is-pop' : ''}`}>
                  <span className="pk-stack" aria-hidden>
                    {POT_SPOTS.slice(0, collectionCount(match.pot, match.bb)).map(([x, y], index) => (
                      <i key={index} className="pk-chip" style={{ left: x, top: y, zIndex: index + 1 }} />
                    ))}
                  </span>
                  <strong>{chips(match.pot, practice)}</strong>
                </div>
                <div className="pk-community">
                  {Array.from({ length: 5 }, (_, index) => (
                    match.board[index]
                      ? <CardFace key={match.board[index].id} card={match.board[index]} faceUp plain flyDelay={index * 140} flipDelay={220 + index * 140} />
                      : <span key={`empty-${index}`} className="pk-slot" />
                  ))}
                </div>
                {match.handLabel && !dealing && <em className="pk-made">{match.handLabel}</em>}
              </div>
            </div>
            </div>
          </div>
          <div className="pk-dock">
            <div ref={youNode} className={`pk-you${wonSeats.has(0) ? ' is-win' : ''}${you?.folded ? ' is-out' : ''}${match.yourTurn && !dealing ? ' is-turn' : ''}`}>
              <span className="pk-you-badge" style={{ '--p': timerPct }}><em>{you?.isButton ? 'D' : 'You'}</em></span>
              <div className="pk-holes is-you">
                {match.yourHole.map((card, index) => (
                  <CardFace key={card.id} card={card} faceUp={holesUp || match.phase === 'finished'} flyDelay={index * 160} />
                ))}
              </div>
              <div className="pk-bank">
                <strong>{chips(match.yourStack, practice)}</strong>
                <ChipStack amount={match.yourBet} bb={match.bb} />
              </div>
            </div>
            {match.phase !== 'finished' && match.yourTurn && !dealing && (
              raising ? (
                <div className="pk-raise">
                  <button type="button" className="is-back" onClick={() => setRaising(false)}>Back</button>
                  <div className="pk-slider">
                    <div className="pk-presets">
                      <button type="button" className={matchedPreset === 'min' ? 'is-on' : ''} onClick={() => setRaiseTo(minTo)}>Min</button>
                      <button type="button" className={matchedPreset === 'half' ? 'is-on' : ''} onClick={() => setRaiseTo(halfTo)}>½</button>
                      <button type="button" className={matchedPreset === 'pot' ? 'is-on' : ''} onClick={() => setRaiseTo(potTo)}>Pot</button>
                      <button type="button" className={matchedPreset === 'max' ? 'is-on' : ''} onClick={() => setRaiseTo(maxTo)}>Max</button>
                    </div>
                    <input
                      type="range"
                      min={minTo}
                      max={maxTo}
                      step="1"
                      value={raiseValue}
                      style={{ '--fill': `${raiseFill}%` }}
                      onChange={(event) => setRaiseTo(Number(event.target.value))}
                    />
                  </div>
                  <button type="button" className="is-raise" disabled={busy} onClick={() => act(raiseTo >= maxTo ? 'allin' : 'raise', raiseTo || minTo)}>
                    {raiseTo >= maxTo ? 'All in' : `Raise ${chips(raiseTo || minTo, practice)}`}
                  </button>
                </div>
              ) : (
                <div className="pk-actions">
                  <button type="button" className="is-fold" disabled={busy} onClick={() => act('fold')}>Fold</button>
                  {match.canCheck && <button type="button" className="is-go" disabled={busy} onClick={() => act('check')}>Check</button>}
                  {match.canCall && <button type="button" className="is-go" disabled={busy} onClick={() => act('call')}>Call {chips(match.callAmount, practice)}</button>}
                  {match.canRaise && (
                    <button
                      type="button"
                      className="is-raise"
                      disabled={busy}
                      onClick={() => {
                        setRaiseTo(minTo);
                        if (maxTo <= minTo + 0.01) act('raise', minTo);
                        else setRaising(true);
                      }}
                    >
                      Raise
                    </button>
                  )}
                  {match.canAllIn && <button type="button" className="is-raise" disabled={busy} onClick={() => act('allin')}>All in</button>}
                </div>
              )
            )}
          </div>
          {showResult && match.result && (() => {
            const youRow = match.result.rows.find((row) => row.seat === 0);
            const delta = youRow?.change || 0;
            const signed = chips(Math.abs(delta), practice);
            const title = match.result.youWon ? 'You won the pot' : match.result.split ? 'Split pot' : youRow?.folded ? 'You folded' : 'Hand over';
            const note = practice ? 'Practice chips' : match.result.youWon ? `${chips(match.result.payout, false)} back` : 'Buy-in settled';
            return (
            <div className="pk-result">
              <div className={`pk-score${match.result.youWon ? ' is-won' : ''}${match.result.split ? ' is-split' : ''}`}>
                <div className="pk-score-top">
                  <div>
                    <h2>{title}</h2>
                    <p>{youRow?.hand || note}</p>
                    <div className="pk-score-change">{delta > 0 ? `+${signed}` : delta < 0 ? `−${signed}` : signed}</div>
                  </div>
                  <div className="pk-score-pot">
                    <em>Pot</em>
                    <strong>{chips(match.result.pot, practice)}</strong>
                  </div>
                </div>
                <ul>
                  {match.result.rows.map((row) => (
                    <li key={row.seat} className={row.change > 0 ? 'is-win' : row.change < 0 ? 'is-loss' : ''}>
                      <span>{row.seat === 0 ? 'You' : row.name}</span>
                      <em>{row.folded ? 'Fold' : (row.hand || '—')}</em>
                      <strong>{row.change > 0 ? `+${chips(row.change, practice)}` : row.change < 0 ? `−${chips(Math.abs(row.change), practice)}` : chips(0, practice)}</strong>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="pk-go"
                  disabled={busy}
                  onClick={async () => {
                    const count = match.players?.length || players;
                    const stake = Number.isFinite(Number(match.buyIn)) ? Number(match.buyIn) : buyIn;
                    setPlayers(count);
                    setBuyIn(stake);
                    setOpening(true);
                    const next = await run('/poker/start', { buyIn: stake, players: count });
                    if (!next) setOpening(false);
                  }}
                >
                  {busy ? 'Dealing…' : 'New table'}
                </button>
              </div>
            </div>
            );
          })()}
          {flights.map((flight) => (
            <span
              key={flight.id}
              className="pk-throw"
              style={{ '--x0': `${flight.x0}px`, '--y0': `${flight.y0}px`, '--x1': `${flight.x1}px`, '--y1': `${flight.y1}px` }}
              onAnimationEnd={() => setFlights((list) => list.filter((item) => item.id !== flight.id))}
            >
              <i className="pk-chip" /><i className="pk-chip" /><i className="pk-chip" />
            </span>
          ))}
          {leaveAsk && inGame && (
            <div className="pk-modal">
              <div className="pk-modal-card">
                <h2>Leave this table?</h2>
                <p>{practice ? 'You will leave this hand.' : 'The buy-in already in the pot stays there.'}</p>
                <div>
                  <button type="button" onClick={() => setLeaveAsk(false)}>Stay</button>
                  <button
                    type="button"
                    className="is-leave"
                    disabled={busy}
                    onClick={async () => {
                      const data = await run('/poker/leave');
                      if (data?.phase === 'finished') navigate(-1);
                    }}
                  >
                    {busy ? 'Leaving…' : 'Leave'}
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
    <SubPageShell d1 title="Hold'em" className="page-poker" onBack={() => (inGame ? setLeaveAsk(true) : navigate(-1))} end={<GameSoundToggle />}>
      {table}
      <div className="pk-shell" onPointerDown={() => soundEngine.unlock()}>
        {error && !match && <p className="pk-error">{error}</p>}
        {!match && !opening && (
          <section className="pk-setup">
            <p>Texas Hold&apos;em</p>
            <h2>Best five cards</h2>
            <div className="pk-pick">
              <div className="pk-head"><span>Players</span><strong>{players}</strong></div>
              <div className="pk-grid">
                {PLAYERS.map((count) => (
                  <button key={count} type="button" className={players === count ? 'is-on' : ''} onClick={() => setPlayers(count)}>{count}</button>
                ))}
              </div>
            </div>
            <div className="pk-pick">
              <div className="pk-head"><span>Buy-in</span><strong>{buyIn === 0 ? 'Free' : chips(buyIn, false)}</strong></div>
              <div className="pk-grid is-money">
                {BUYS.map((amount) => (
                  <button key={amount} type="button" className={buyIn === amount ? 'is-on' : ''} onClick={() => setBuyIn(amount)}>
                    {amount === 0 ? 'Free' : chips(amount, false)}
                  </button>
                ))}
              </div>
              <p className="pk-note">{buyIn === 0 ? 'Practice chips. Blinds 2 / 5.' : 'One hand. Blinds come out of the buy-in. 5% on profit.'}</p>
            </div>
            <button type="button" className="pk-go" disabled={busy} onClick={() => { setOpening(true); run('/poker/start', { buyIn, players }).then((next) => { if (!next) setOpening(false); }); }}>
              {busy ? 'Dealing…' : 'Lets Play'}
            </button>
          </section>
        )}
      </div>
    </SubPageShell>
  );
}
