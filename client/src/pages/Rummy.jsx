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
const POINTS = [0, 0.1, 0.25, 0.5, 1, 2, 5];
const SHUFFLE_MS = 1600;
const DEAL_MS = 1650;
const DEAL_SPOTS = {
  1: [{ x: '46%', y: '10%' }],
  2: [{ x: '8%', y: '24%' }, { x: '82%', y: '24%' }],
  3: [{ x: '6%', y: '32%' }, { x: '46%', y: '8%' }, { x: '82%', y: '32%' }],
  4: [{ x: '5%', y: '34%' }, { x: '24%', y: '8%' }, { x: '66%', y: '8%' }, { x: '84%', y: '34%' }],
  5: [{ x: '3%', y: '36%' }, { x: '18%', y: '10%' }, { x: '46%', y: '5%' }, { x: '70%', y: '10%' }, { x: '86%', y: '36%' }],
};

function dealFlights(opponents) {
  const spots = DEAL_SPOTS[opponents] || DEAL_SPOTS[1];
  const cards = [];
  let delay = 0;
  for (let round = 0; round < 3; round += 1) {
    spots.forEach((spot, index) => {
      cards.push({ id: `${index}-${round}`, x: spot.x, y: spot.y, delay });
      delay += 90;
    });
  }
  return cards;
}

function rupee(amount) {
  const value = Number(amount) || 0;
  return value % 1 === 0 ? `₹${value}` : `₹${value.toFixed(2)}`;
}

function DealLoading() {
  return (
    <div className="ry-load">
      <p>Points Rummy</p>
      <h2>13 cards</h2>
      <div className="ry-riffle" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className="ry-back-card" style={{ '--i': i }} />
        ))}
      </div>
      <strong>Dealing…</strong>
    </div>
  );
}

function localBox(el, root) {
  if (!el || !root) return null;
  const rect = el.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const style = getComputedStyle(root);
  const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
  if (matrix.isIdentity) {
    const rootRect = root.getBoundingClientRect();
    return { x: cx - w / 2 - rootRect.left, y: cy - h / 2 - rootRect.top, w, h };
  }
  const origin = style.transformOrigin.split(' ');
  const ox = parseFloat(origin[0]) || 0;
  const oy = parseFloat(origin[1]) || 0;
  const point = matrix.inverse().transformPoint(new DOMPoint(cx - (root.offsetLeft + ox), cy - (root.offsetTop + oy)));
  return { x: point.x + ox - w / 2, y: point.y + oy - h / 2, w, h };
}

function CardFace({ card, tiny, faceDown }) {
  if (!card) return null;
  if (faceDown) return <span className={`ry-back-card ry-card${tiny ? ' is-tiny' : ''}`} />;
  if (card.joker) {
    return (
      <span className={`ry-card is-joker${tiny ? ' is-tiny' : ''}`}>
        <span className="ry-corner"><strong>J</strong></span>
        <em className="ry-pip" aria-hidden>★</em>
        <span className="ry-corner is-foot"><strong>J</strong></span>
      </span>
    );
  }
  return (
    <span className={`ry-card${card.red ? ' is-red' : ''}${tiny ? ' is-tiny' : ''}`}>
      <span className="ry-corner"><strong>{card.label}</strong><em>{card.symbol}</em></span>
      <em className="ry-pip">{card.symbol}</em>
      <span className="ry-corner is-foot"><strong>{card.label}</strong><em>{card.symbol}</em></span>
    </span>
  );
}

export default function Rummy() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [config, setConfig] = useState(null);
  const [match, setMatch] = useState(null);
  const [players, setPlayers] = useState(2);
  const [pointValue, setPointValue] = useState(0);
  const [groups, setGroups] = useState([]);
  const [madeKeys, setMadeKeys] = useState([]);
  const [selected, setSelected] = useState([]);
  const [seconds, setSeconds] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [opening, setOpening] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [introStep, setIntroStep] = useState('shuffle');
  const [flight, setFlight] = useState(null);
  const [holdId, setHoldId] = useState(null);
  const runRef = useRef(null);
  const tossedRef = useRef(null);
  const liveRef = useRef(null);
  const closedRef = useRef(null);
  const openRef = useRef(null);
  const cardNodes = useRef(new Map());
  const pendingRef = useRef(null);
  const flightRef = useRef(null);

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
    api('/rummy/config')
      .then((data) => {
        setConfig(data);
        if (data.match) setMatch(data.match);
      })
      .catch((err) => setError(err.message || 'Could not load Rummy'));
  }, []);

  const handKey = match?.yourHand?.map((card) => card.id).join(',') || '';
  const groupKey = (match?.yourGroups || []).map((group) => group.map((card) => card.id).join('.')).join('|');
  useEffect(() => {
    setGroups(match?.yourGroups || []);
    setMadeKeys([]);
    setSelected([]);
  }, [handKey, groupKey, match?.phase]);

  useEffect(() => {
    if (match && match.phase !== 'toss') setOpening(false);
  }, [match?.id, match?.phase]);

  useEffect(() => {
    if (match?.phase !== 'toss') return undefined;
    setIntroStep('shuffle');
    const dealTimer = setTimeout(() => setIntroStep('deal'), SHUFFLE_MS);
    return () => clearTimeout(dealTimer);
  }, [match?.id, match?.phase]);

  useEffect(() => {
    if (match?.phase !== 'toss') return undefined;
    tossedRef.current = match.id;
    const timer = setTimeout(() => runRef.current?.('/rummy/ready'), SHUFFLE_MS + DEAL_MS);
    return () => clearTimeout(timer);
  }, [match?.id, match?.phase]);

  useEffect(() => {
    if (!match || match.phase === 'toss' || tossedRef.current !== match.id) return undefined;
    tossedRef.current = null;
    setFlipping(true);
    const timer = setTimeout(() => setFlipping(false), 520);
    return () => clearTimeout(timer);
  }, [match?.id, match?.phase]);

  useEffect(() => {
    if (!match || match.turn == null || match.turn === 0) return undefined;
    if (match.phase !== 'pick' && match.phase !== 'discard') return undefined;
    const timer = setTimeout(() => runRef.current?.('/rummy/step'), 700);
    return () => clearTimeout(timer);
  }, [match?.id, match?.phase, match?.turn, match?.log?.at(-1)]);

  useEffect(() => {
    if (!match) return undefined;
    const waiting = match.phase === 'show' && match.declarer !== 0;
    const inTurn = match.phase === 'pick' || match.phase === 'discard';
    const ms = waiting ? match.showLeftMs : inTurn ? match.turnLeftMs : null;
    if (ms == null) {
      setSeconds(null);
      return undefined;
    }
    const started = Date.now();
    setSeconds(Math.ceil(ms / 1000));
    const timer = setInterval(() => {
      const left = ms - (Date.now() - started);
      setSeconds(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0 && (waiting || match.yourTurn)) {
        clearInterval(timer);
        runRef.current?.('/rummy/timeout');
      }
    }, 250);
    return () => clearInterval(timer);
  }, [match?.id, match?.phase, match?.turn, match?.turnLeftMs, match?.showLeftMs, match?.declarer]);

  useEffect(() => {
    if (match?.phase !== 'toss') return;
    soundEngine.play('cardShuffle');
  }, [match?.id, match?.phase]);

  useEffect(() => {
    if (match?.phase !== 'finished' || !match.result) return;
    soundEngine.play(match.result.youWon ? 'win' : 'lose');
  }, [match?.id, match?.phase, match?.result?.youWon]);

  useLayoutEffect(() => {
    const pending = pendingRef.current;
    if (!pending || !liveRef.current) return undefined;
    const destEl = pending.kind === 'pick' ? cardNodes.current.get(pending.card.id) : openRef.current;
    if (!destEl) return undefined;
    const to = localBox(destEl, liveRef.current);
    if (!to) return undefined;
    pendingRef.current = null;
    setFlight({
      card: pending.card,
      faceDown: pending.faceDown,
      kind: pending.kind,
      from: pending.from,
      to,
      token: pending,
    });
    return () => {
      if (!pending.done && pendingRef.current == null) pendingRef.current = pending;
    };
  }, [groups, match?.openCard?.id]);

  useLayoutEffect(() => {
    const el = flightRef.current;
    if (!el || !flight) return undefined;
    const dx = flight.from.x - flight.to.x;
    const dy = flight.from.y - flight.to.y;
    const sx = flight.to.w ? flight.from.w / flight.to.w : 1;
    const sy = flight.to.h ? flight.from.h / flight.to.h : 1;
    const anim = el.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) rotate(-3deg)`, offset: 0 },
      { transform: `translate(${dx * 0.46}px, ${dy * 0.4 - 26}px) scale(${(sx + 1.03) / 2}, ${(sy + 1.03) / 2}) rotate(2deg)`, offset: 0.42 },
      { transform: 'translate(0px, 0px) scale(1, 1) rotate(0deg)', offset: 1 },
    ], {
      duration: 520,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      fill: 'both',
    });
    let stopped = false;
    const finish = () => {
      if (stopped) return;
      stopped = true;
      if (flight.token) flight.token.done = true;
      setFlight(null);
      setHoldId(null);
    };
    anim.onfinish = finish;
    const timer = setTimeout(finish, 700);
    return () => {
      stopped = true;
      anim.cancel();
      clearTimeout(timer);
    };
  }, [flight]);

  const toggle = (id) => {
    soundEngine.play('cardTap');
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const groupSelected = () => {
    if (selected.length < 2) return;
    const chosen = new Set(selected);
    const next = [];
    const moved = [];
    groups.forEach((group) => {
      const stay = group.filter((card) => !chosen.has(card.id));
      const take = group.filter((card) => chosen.has(card.id));
      if (stay.length) next.push(stay);
      moved.push(...take);
    });
    if (moved.length) next.push(moved);
    setGroups(next);
    setMadeKeys((keys) => keys.concat(moved.map((card) => card.id).join(',')));
    setSelected([]);
  };

  const idGroups = (skipId) => groups
    .map((group) => group.map((card) => card.id).filter((id) => id !== skipId))
    .filter((group) => group.length);

  const pick = async (source) => {
    soundEngine.unlock();
    const from = localBox(source === 'open' ? openRef.current : closedRef.current, liveRef.current);
    const before = new Set((match?.yourHand || []).map((card) => card.id));
    const next = await run('/rummy/pick', { source });
    if (!next || !from) return;
    const card = (next.yourHand || []).find((item) => !before.has(item.id));
    if (!card) return;
    setHoldId(card.id);
    pendingRef.current = { kind: 'pick', card, faceDown: false, from, done: false };
    soundEngine.play('cardPlace');
  };

  const discard = async () => {
    if (selected.length !== 1) return;
    const cardId = selected[0];
    const card = groups.flat().find((item) => item.id === cardId);
    const from = localBox(cardNodes.current.get(cardId), liveRef.current);
    setHoldId(cardId);
    const next = await run('/rummy/discard', { cardId, groups: idGroups(cardId) });
    if (!next || !from || !card) {
      setHoldId(null);
      return;
    }
    pendingRef.current = { kind: 'discard', card, faceDown: false, from, done: false };
    soundEngine.play('cardPlace');
  };

  const declare = async () => {
    const cardId = selected.length === 1 ? selected[0] : '';
    const next = await run('/rummy/declare', { cardId, groups: idGroups(cardId) });
    if (next) soundEngine.play('cardPlace');
  };

  const inGame = match && match.phase !== 'finished';
  const you = match?.players?.find((player) => player.isYou);
  const yourDiscard = match?.phase === 'discard' && match.yourTurn;
  const yourPlay = Boolean(match?.yourTurn && (match.phase === 'pick' || match.phase === 'discard'));
  const turnName = match?.players?.find((player) => player.isTurn && !player.isYou)?.name;
  const intro = match?.phase === 'toss' ? introStep : null;
  const opponentCount = match?.players?.filter((player) => !player.isYou).length || 1;
  const prompt = !match
    ? ''
    : intro === 'shuffle'
      ? 'Shuffling'
      : intro === 'deal'
        ? 'Dealing'
        : match.phase === 'toss'
      ? 'Toss'
      : match.phase === 'show'
        ? (match.declarer === 0 ? 'Waiting for the table' : 'Show your groups')
        : match.yourTurn && match.phase === 'pick'
          ? 'Your turn · Pick a card'
          : match.yourTurn && match.phase === 'discard'
            ? 'Your turn · Discard'
            : turnName
              ? `${turnName}'s turn`
              : 'Points Rummy';

  const table = (opening || match) && createPortal(
    <div ref={liveRef} className={`ry-live${intro === 'shuffle' ? ' is-mix' : ''}${intro === 'deal' ? ' is-deal' : ''}${flipping ? ' is-flip' : ''}${yourPlay ? ' is-you' : ''}${match?.yourTurn && match?.phase === 'pick' ? ' is-pick' : ''}`} onPointerDown={() => soundEngine.unlock()}>
      {!match ? <DealLoading /> : (
      <>
      <header className="ry-bar">
        <button
          type="button"
          className="ry-exit"
          aria-label="Leave table"
          onClick={() => (match.phase === 'finished' ? (setMatch(null), setOpening(false), setError('')) : setLeaveAsk(true))}
        >
          ←
        </button>
        <div className="ry-title">
          <strong>Points Rummy</strong>
          <span>{prompt}</span>
        </div>
        <span className="ry-pill">Wild {match.wildRank === 'A' && match.wildCard?.joker ? 'A' : match.wildRank}</span>
        {match.phase !== 'finished' && (
          <span className="ry-pill ry-score" aria-label="Your points">
            <em>You</em>
            <strong>{you?.out ? you.points : (match.yourPoints ?? 0)}</strong>
          </span>
        )}
        {seconds != null && <span className={`ry-pill ry-timer${seconds <= 10 ? ' is-low' : ''}`}>{seconds}s</span>}
        <GameSoundToggle />
      </header>
      {error && <p className="ry-error">{error}</p>}

      <div className="ry-stage">
        <div className="ry-felt">
          <div className={`ry-seats is-${match.players.filter((player) => !player.isYou).length}`}>
            {match.players.filter((player) => !player.isYou).map((player) => (
              <div key={player.seat} className={`ry-seat${player.isTurn ? ' is-turn' : ''}${player.out ? ' is-out' : ''}`}>
                <div className="ry-seat-plate">
                  <span className="ry-avatar">
                    <img src={getAvatarSrc({ avatar_url: player.avatarUrl })} alt="" />
                  </span>
                  <span className="ry-seat-meta">
                    <strong>{player.name}</strong>
                    <em>{player.out ? `${player.points} pts` : player.isTurn ? 'Turn' : `${player.cards} cards`}</em>
                  </span>
                </div>
                {!player.out && (
                  <div className="ry-fan" aria-hidden>
                    <span className="ry-back-card" />
                    <span className="ry-back-card" />
                    <span className="ry-back-card" />
                  </div>
                )}
              </div>
            ))}
          </div>
          <button ref={closedRef} type="button" className="ry-slot ry-slot-closed" disabled={busy || !(match.yourTurn && match.phase === 'pick')} onClick={() => pick('closed')} aria-label={`Closed deck, ${match.closedCount} cards`}>
            <span className={`ry-deck-stack${intro === 'shuffle' ? ' is-shuffle' : ''}`}>
              <span className="ry-back-card" />
              <span className="ry-back-card" />
              <span className="ry-back-card" />
            </span>
            <em className="ry-slot-name">Closed</em>
          </button>
          <button ref={openRef} type="button" className={`ry-slot ry-slot-open${flight?.kind === 'discard' ? ' is-hold' : ''}`} disabled={busy || !(match.yourTurn && match.phase === 'pick' && match.canPickOpen)} onClick={() => pick('open')} aria-label="Open deck">
            {match.openCard ? <CardFace card={match.openCard} faceDown={Boolean(intro)} /> : <span className="ry-empty">Open</span>}
            <em className="ry-slot-name">Open</em>
          </button>
          <div className="ry-slot ry-slot-wild" aria-label="Wild card">
            <CardFace card={match.wildCard} faceDown={Boolean(intro)} />
            <em className="ry-slot-name">Wild</em>
          </div>
          {match.finishCard && (
            <div className="ry-slot ry-slot-finish" aria-label="Finish card">
              <CardFace card={match.finishCard} />
            </div>
          )}
          {intro === 'shuffle' && (
            <div className="ry-mix" aria-hidden>
              {Array.from({ length: 10 }, (_, i) => (
                <span key={i} className="ry-back-card" style={{ '--i': i }} />
              ))}
            </div>
          )}
          {intro === 'deal' && (
            <div className="ry-deal-layer" aria-hidden>
              {dealFlights(opponentCount).map((card) => (
                <span key={card.id} className="ry-deal-fly" style={{ '--x': card.x, '--y': card.y, '--delay': `${card.delay}ms` }} />
              ))}
            </div>
          )}
        </div>
      </div>

      {match.phase !== 'finished' && (
        <div className="ry-dock">
          {you && <p className="ry-you">You · {you.cards} cards{you.out ? ` · ${you.points} pts` : ''}</p>}
          <div className="ry-hand">
            {(() => {
              let dealIndex = 0;
              return handRows(groups, match.wildRank, madeKeys).map((row, rowIndex) => (
              <div className="ry-row" key={rowIndex}>
                {row.map((piece) => {
                  const made = madeKeys.includes(piece.cards.map((card) => card.id).join(','));
                  const label = piece.kind
                    ? MELD_LABEL[piece.kind]
                    : made && piece.cards.length >= 3
                      ? 'Invalid'
                      : '';
                  const tone = piece.kind === 'pure' ? 'is-pure' : piece.kind === 'impure' ? 'is-seq' : piece.kind === 'set' ? 'is-set' : label ? 'is-bad' : 'is-plain';
                  return (
                    <div
                      key={piece.cards.map((card) => card.id).join('-')}
                      className={`ry-group${tone ? ` ${tone}` : ''}`}
                      style={{ flexGrow: piece.cards.length }}
                    >
                      <div className="ry-group-cards">
                        {(piece.kind === 'pure' || piece.kind === 'impure' ? sequenceOrder(piece.cards) : piece.cards).map((card) => {
                          const order = dealIndex;
                          dealIndex += 1;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              ref={(node) => {
                                if (node) cardNodes.current.set(card.id, node);
                                else cardNodes.current.delete(card.id);
                              }}
                              style={{ '--i': order }}
                              className={`${selected.includes(card.id) ? 'is-on' : ''}${holdId === card.id ? ' is-hold' : ''}`}
                              onClick={() => intro ? undefined : toggle(card.id)}
                            >
                              <CardFace card={card} faceDown={Boolean(intro)} />
                              {!intro && !card.joker && card.rank === match.wildRank && <i>J</i>}
                            </button>
                          );
                        })}
                      </div>
                      {label && <span className="ry-group-label">{label}</span>}
                    </div>
                  );
                })}
              </div>
            ));
            })()}
          </div>
          {!intro && <div className="ry-actions">
            {match.phase === 'pick' && match.yourTurn && (
              <button type="button" className="is-drop" disabled={busy} onClick={() => run('/rummy/drop')}>Drop</button>
            )}
            <button type="button" className="is-group" disabled={busy || selected.length < 2} onClick={groupSelected}>Group</button>
            <button type="button" className="is-arrange" disabled={busy} onClick={() => run('/rummy/arrange')}>Arrange</button>
            {yourDiscard && <button type="button" className="is-play" disabled={busy || selected.length !== 1} onClick={discard}>Discard</button>}
            {yourDiscard && <button type="button" className="is-show" disabled={busy || !match.canShow} onClick={declare}>Declare</button>}
            {match.phase === 'show' && match.declarer !== 0 && (
              <button type="button" className="is-show" disabled={busy} onClick={() => run('/rummy/show', { groups: idGroups() })}>Submit</button>
            )}
          </div>}
        </div>
      )}

      {match.phase === 'finished' && match.result && (
        <div className="ry-result">
          <div className={`ry-result-card ry-scoreboard${match.result.youWon ? ' is-won' : ''}`}>
            <header className="ry-score-head">
              <div>
                <h2>{match.result.youWon ? 'You won' : 'Hand over'}</h2>
                <p>{match.result.youWon ? 'Lowest points' : `${match.result.winnerName || 'The table'} won`}</p>
              </div>
              <div className="ry-result-pot">
                <small>{match.pointValue > 0 ? 'POINTS' : 'PRACTICE'}</small>
                <strong>{match.result.yourPoints}</strong>
                <em>
                  {match.pointValue > 0
                    ? (match.result.youWon ? `${rupee(match.result.payout)} added` : `${rupee(match.result.loss)} lost`)
                    : 'Free hand'}
                </em>
              </div>
            </header>
            <ul className={`ry-score-row is-${match.result.rows.length}`}>
              {match.result.rows.map((row) => (
                <li key={row.seat} className={row.reason === 'winner' ? 'is-win' : ''}>
                  <span>{row.seat === 0 ? 'You' : row.name}</span>
                  <strong>{row.points}</strong>
                  <em>{{ first: 'Drop', middle: 'Drop', timeout: 'Time', invalid: 'Invalid' }[row.reason] || 'pts'}</em>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="ry-go"
              disabled={busy}
              onClick={async () => {
                const count = match.players?.length || players;
                const value = Number.isFinite(Number(match.pointValue)) ? Number(match.pointValue) : pointValue;
                setPlayers(count);
                setPointValue(value);
                setOpening(true);
                const next = await run('/rummy/start', { pointValue: value, players: count });
                if (!next) setOpening(false);
              }}
            >
              {busy ? 'Dealing…' : 'New table'}
            </button>
          </div>
        </div>
      )}

      {leaveAsk && inGame && (
        <div className="ry-modal">
          <div className="ry-modal-card">
            <h2>Leave this table?</h2>
            <p>{match.pointValue > 0 ? 'You drop. The points are taken from your wallet.' : 'You will leave this hand.'}</p>
            <div>
              <button type="button" onClick={() => setLeaveAsk(false)}>Stay</button>
              <button type="button" disabled={busy} onClick={async () => { const data = await run('/rummy/leave'); if (data) navigate(-1); }}>Exit</button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
      {flight && (
        <div
          ref={flightRef}
          className="ry-flight"
          style={{
            left: flight.to.x,
            top: flight.to.y,
            width: flight.to.w,
            height: flight.to.h,
            transform: `translate(${flight.from.x - flight.to.x}px, ${flight.from.y - flight.to.y}px) scale(${flight.to.w ? flight.from.w / flight.to.w : 1}, ${flight.to.h ? flight.from.h / flight.to.h : 1})`,
          }}
        >
          <CardFace card={flight.card} faceDown={flight.faceDown} />
        </div>
      )}
    </div>,
    document.body,
  );

  return (
    <SubPageShell
      d1
      title="Rummy"
      className="page-rummy"
      onBack={() => (inGame ? setLeaveAsk(true) : navigate(-1))}
      end={<GameSoundToggle />}
    >
      <div className="ry-shell" onPointerDown={() => soundEngine.unlock()}>
        {error && <p className="ry-error">{error}</p>}

        {!match && !opening && (
          <section className="ry-lobby ry-setup">
            <div className="ry-setup-card">
              <span className="ry-mark" aria-hidden><i /><i /><i /></span>
              <span className="ry-setup-copy">
                <small>Points Rummy</small>
                <b>13 cards</b>
                <em>One pure sequence, then show.</em>
              </span>
              <span className="ry-count">13<em>cards</em></span>
            </div>
            <div className="ry-pick">
              <div className="ry-pick-head"><span>Players</span><strong>{players}</strong></div>
              <div className="ry-counts">
                {PLAYERS.map((count) => (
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
            <div className="ry-pick">
              <div className="ry-pick-head">
                <span>Point value</span>
                <strong>{pointValue === 0 ? 'Practice' : rupee(pointValue)}</strong>
              </div>
              <button
                type="button"
                className={`ry-free${pointValue === 0 ? ' is-on' : ''}`}
                onClick={() => {
                  soundEngine.play('uiTap');
                  setPointValue(0);
                }}
              >
                Free
              </button>
              <div className="ry-points">
                {(config?.pointOptions || POINTS).filter((value) => value > 0).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={value === pointValue ? 'is-on' : ''}
                    onClick={() => {
                      soundEngine.play('uiTap');
                      setPointValue(value);
                    }}
                  >
                    {rupee(value)}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="ry-go"
              disabled={busy || !config}
              onClick={async () => {
                setOpening(true);
                const next = await run('/rummy/start', { pointValue, players });
                if (!next) setOpening(false);
              }}
            >
              {busy ? 'Dealing…' : pointValue === 0 ? 'Lets Play' : `Deal · ${rupee(pointValue)}`}
            </button>
          </section>
        )}
        {table}
      </div>
    </SubPageShell>
  );
}


const RANK_HIGH = { A: 14, K: 13, Q: 12, J: 11, 10: 10, 9: 9, 8: 8, 7: 7, 6: 6, 5: 5, 4: 4, 3: 3, 2: 2 };
const RANK_LOW = { ...RANK_HIGH, A: 1 };
const MELD_LABEL = { pure: 'Pure sequence', impure: 'Sequence', set: 'Set' };

function isPrinted(card) {
  return Boolean(card?.joker || card?.rank === 'PJ');
}

function sameRun(cards, table) {
  if (cards.length < 3) return false;
  const suit = cards[0].suit;
  if (!suit || suit === 'J' || cards.some((card) => card.suit !== suit)) return false;
  const values = cards.map((card) => table[card.rank]).sort((a, b) => a - b);
  if (values.some((value) => value == null) || new Set(values).size !== values.length) return false;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] !== values[i - 1] + 1) return false;
  }
  return true;
}

function runWithJokers(naturals, jokers) {
  if (!naturals.length) return jokers >= 3;
  const suit = naturals[0].suit;
  if (!suit || suit === 'J' || naturals.some((card) => card.suit !== suit)) return false;
  if (new Set(naturals.map((card) => card.rank)).size !== naturals.length) return false;
  const fits = (table) => {
    const values = naturals.map((card) => table[card.rank]).sort((a, b) => a - b);
    if (values.some((value) => value == null)) return false;
    let gaps = 0;
    for (let i = 1; i < values.length; i += 1) gaps += values[i] - values[i - 1] - 1;
    return jokers >= gaps;
  };
  return fits(RANK_HIGH) || fits(RANK_LOW);
}

function isSet(cards, wildRank) {
  if (cards.length < 3 || cards.length > 4) return false;
  const printed = cards.filter(isPrinted);
  const faces = cards.filter((card) => !isPrinted(card));
  const naturals = faces.filter((card) => card.rank !== wildRank);
  const wilds = faces.filter((card) => card.rank === wildRank);
  const rank = naturals[0]?.rank || wildRank;
  if (!rank || naturals.some((card) => card.rank !== rank)) return false;
  const sameRankWilds = rank === wildRank ? wilds : [];
  const substitutes = printed.length + (rank === wildRank ? 0 : wilds.length);
  const used = naturals.concat(sameRankWilds);
  if (!used.length) return false;
  const suits = used.map((card) => card.suit);
  if (new Set(suits).size !== suits.length) return false;
  return used.length + substitutes === cards.length;
}

function meldKind(cards, wildRank) {
  if (!cards || cards.length < 3) return null;
  if (isSet(cards, wildRank)) return 'set';
  const wilds = [];
  const fixed = [];
  cards.forEach((card) => {
    if (!isPrinted(card) && card.rank === wildRank) wilds.push(card);
    else fixed.push(card);
  });
  let pure = false;
  let impure = false;
  const masks = 1 << wilds.length;
  for (let mask = 0; mask < masks; mask += 1) {
    const naturals = fixed.filter((card) => !isPrinted(card));
    let jokers = fixed.filter(isPrinted).length;
    wilds.forEach((card, index) => {
      if (mask & (1 << index)) jokers += 1;
      else naturals.push(card);
    });
    if (jokers === 0 && (sameRun(naturals, RANK_HIGH) || sameRun(naturals, RANK_LOW))) pure = true;
    else if (runWithJokers(naturals, jokers)) impure = true;
  }
  if (pure) return 'pure';
  if (impure) return 'impure';
  return null;
}

function sequenceOrder(cards) {
  const jokers = cards.filter((card) => card.joker);
  const faces = cards.filter((card) => !card.joker);
  const useLow = faces.some((card) => card.rank === 'A') && faces.some((card) => card.rank === '2');
  const table = useLow ? RANK_LOW : RANK_HIGH;
  faces.sort((a, b) => (table[a.rank] || 0) - (table[b.rank] || 0));
  return faces.concat(jokers);
}

function handRows(groups, wildRank, madeKeys) {
  const rows = [[], []];
  let row = 0;
  let used = 0;

  const addLoose = (card) => {
    if (row === 0 && used >= 7) {
      row = 1;
      used = 0;
    }
    const line = rows[row];
    const last = line[line.length - 1];
    if (last?.loose) last.cards.push(card);
    else line.push({ cards: [card], kind: null, loose: true });
    used += 1;
  };

  groups.forEach((cards) => {
    const kind = meldKind(cards, wildRank);
    const made = madeKeys.includes(cards.map((card) => card.id).join(','));
    const keep = Boolean(kind) || made;
    if (!keep) {
      cards.forEach(addLoose);
      return;
    }
    if (row === 0 && used > 0 && used + cards.length > 7) {
      row = 1;
      used = 0;
    }
    rows[row].push({ cards, kind, loose: false });
    used += cards.length;
    if (row === 0 && used >= 7) {
      row = 1;
      used = 0;
    }
  });

  return rows.filter((line) => line.some((piece) => piece.cards.length));
}
