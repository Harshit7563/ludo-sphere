import { useEffect, useRef, useState } from 'react';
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

function CardFace({ card, tiny, faceDown }) {
  if (!card) return null;
  if (faceDown) return <span className={`ry-back-card ry-card${tiny ? ' is-tiny' : ''}`} />;
  if (card.joker) {
    return (
      <span className={`ry-card is-joker${tiny ? ' is-tiny' : ''}`}>
        <span className="ry-corner"><strong>J</strong><em>★</em></span>
        <em className="ry-pip">Joker</em>
        <span className="ry-corner is-foot"><strong>J</strong><em>★</em></span>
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
  const runRef = useRef(null);
  const tossedRef = useRef(null);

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
    if (match?.phase !== 'toss') return undefined;
    tossedRef.current = match.id;
    const timer = setTimeout(() => runRef.current?.('/rummy/ready'), 1800);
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
    const playing = match.yourTurn && (match.phase === 'pick' || match.phase === 'discard');
    const ms = waiting ? match.showLeftMs : playing ? match.turnLeftMs : null;
    if (ms == null) {
      setSeconds(null);
      return undefined;
    }
    const started = Date.now();
    setSeconds(Math.ceil(ms / 1000));
    const timer = setInterval(() => {
      const left = ms - (Date.now() - started);
      setSeconds(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0) {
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
    const next = await run('/rummy/pick', { source });
    if (next) soundEngine.play('cardPlace');
  };

  const discard = async () => {
    if (selected.length !== 1) return;
    const cardId = selected[0];
    const next = await run('/rummy/discard', { cardId, groups: idGroups(cardId) });
    if (next) soundEngine.play('cardPlace');
  };

  const declare = async () => {
    const cardId = selected.length === 1 ? selected[0] : '';
    const next = await run('/rummy/declare', { cardId, groups: idGroups(cardId) });
    if (next) soundEngine.play('cardPlace');
  };

  const inGame = match && match.phase !== 'finished';
  const you = match?.players?.find((player) => player.isYou);
  const yourDiscard = match?.phase === 'discard' && match.yourTurn;
  const prompt = !match
    ? ''
    : match.phase === 'toss'
      ? 'Toss'
      : match.phase === 'show'
        ? 'Show your groups'
        : match.yourTurn && match.phase === 'pick'
          ? 'Pick a card'
          : match.yourTurn && match.phase === 'discard'
            ? 'Discard one card'
            : (match.log?.[match.log.length - 1] || 'Points Rummy');

  const loading = match ? match.phase === 'toss' : opening;
  const shuffling = match?.phase === 'toss';
  const table = (opening || match) && createPortal(
    <div className={`ry-live${shuffling ? ' is-shuffle' : ''}${flipping ? ' is-flip' : ''}`} onPointerDown={() => soundEngine.unlock()}>
      {loading || !match ? <DealLoading /> : (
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
            <strong>{you?.out ? you.points : (match.yourPoints ?? 0)}</strong>
            <em>pts</em>
          </span>
        )}
        {seconds != null && <span className={`ry-pill ry-timer${seconds <= 10 ? ' is-low' : ''}`}>{seconds}s</span>}
        <GameSoundToggle />
      </header>
      {error && <p className="ry-error">{error}</p>}

      <div className="ry-stage">
        <div className="ry-felt">
          <div className="ry-seats">
            {match.players.filter((player) => !player.isYou).map((player) => (
              <div key={player.seat} className={`ry-seat${player.isTurn ? ' is-turn' : ''}${player.out ? ' is-out' : ''}`}>
                <img src={getAvatarSrc({ avatar_url: player.avatarUrl })} alt="" />
                <strong>{player.name}</strong>
                <span>{player.out ? `${player.points} pts` : `${player.cards}`}</span>
              </div>
            ))}
          </div>
          <button type="button" className="ry-slot ry-slot-closed" disabled={busy || !(match.yourTurn && match.phase === 'pick')} onClick={() => pick('closed')} aria-label={`Closed deck, ${match.closedCount} cards`}>
            <span className={`ry-deck-stack${shuffling ? ' is-shuffle' : ''}`}>
              <span className="ry-back-card" />
              <span className="ry-back-card" />
              <span className="ry-back-card" />
            </span>
          </button>
          <button type="button" className="ry-slot ry-slot-open" disabled={busy || !(match.yourTurn && match.phase === 'pick' && match.canPickOpen)} onClick={() => pick('open')} aria-label="Open deck">
            {match.openCard ? <CardFace card={match.openCard} faceDown={shuffling} /> : <span className="ry-empty">Open</span>}
          </button>
          <div className="ry-slot ry-slot-wild" aria-label="Wild card">
            <CardFace card={match.wildCard} faceDown={shuffling} />
          </div>
          {match.finishCard && (
            <div className="ry-slot ry-slot-finish" aria-label="Finish card">
              <CardFace card={match.finishCard} />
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
                        {piece.cards.map((card) => {
                          const order = dealIndex;
                          dealIndex += 1;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              style={{ '--i': order }}
                              className={selected.includes(card.id) ? 'is-on' : ''}
                              onClick={() => shuffling ? undefined : toggle(card.id)}
                            >
                              <CardFace card={card} faceDown={shuffling} />
                              {!shuffling && isWildFace(card, match) && <i>W</i>}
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
          {!shuffling && <div className="ry-actions">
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
          <div className="ry-result-card">
            <h2>{match.result.youWon ? 'You won' : `${match.result.winnerName || 'The table'} won`}</h2>
            <p>
              {match.pointValue > 0
                ? (match.result.youWon ? `${rupee(match.result.payout)} added` : `${rupee(match.result.loss)} lost`)
                : 'Practice hand'}
            </p>
            <ul>
              {match.result.rows.map((row) => (
                <li key={row.seat}>
                  <span>{row.name}</span>
                  <strong>{row.points} pts{row.reason && row.reason !== 'winner' && row.reason !== 'show' ? ` · ${row.reason}` : ''}</strong>
                </li>
              ))}
            </ul>
            <button type="button" className="ry-go" onClick={() => { setMatch(null); setOpening(false); setError(''); }}>New table</button>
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
    </div>,
    document.body,
  );

  return (
    <SubPageShell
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


function isWildFace(card, match) {
  if (!card || !match) return false;
  return card.joker || card.rank === match.wildRank;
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
