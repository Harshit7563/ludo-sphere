import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SubPageShell from '../components/SubPageShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { getAvatarSrc } from '../data/kungFuPandaAvatars';
import { soundEngine } from '../audio/soundEngine';

const PLAYERS = [2, 3, 4, 5, 6];
const POINTS = [0, 0.1, 0.25, 0.5, 1, 2, 5];

function rupee(amount) {
  const value = Number(amount) || 0;
  return value % 1 === 0 ? `₹${value}` : `₹${value.toFixed(2)}`;
}

function CardFace({ card, tiny }) {
  if (!card) return null;
  if (card.joker) {
    return (
      <span className={`ry-card is-joker${tiny ? ' is-tiny' : ''}`}>
        <strong>J</strong>
        <em>Joker</em>
      </span>
    );
  }
  return (
    <span className={`ry-card${card.red ? ' is-red' : ''}${tiny ? ' is-tiny' : ''}`}>
      <strong>{card.label}</strong>
      <em>{card.symbol}</em>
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
  const [selected, setSelected] = useState([]);
  const [seconds, setSeconds] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaveAsk, setLeaveAsk] = useState(false);
  const runRef = useRef(null);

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
  useEffect(() => {
    setGroups(match?.yourGroups || []);
    setSelected([]);
  }, [handKey, match?.phase]);

  useEffect(() => {
    if (match?.phase !== 'toss') return undefined;
    const timer = setTimeout(() => runRef.current?.('/rummy/ready'), 1800);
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
  const need = Math.round(pointValue * 80 * 100) / 100;
  const yourDiscard = match?.phase === 'discard' && match.yourTurn;

  return (
    <SubPageShell
      title="Rummy"
      className="page-rummy"
      onBack={() => (inGame ? setLeaveAsk(true) : navigate(-1))}
    >
      <div className="ry-shell" onPointerDown={() => soundEngine.unlock()}>
        {error && <p className="ry-error">{error}</p>}

        {!match && (
          <section className="ry-lobby">
            <div className="ry-hero">
              <p>Points Rummy</p>
              <h2>13 cards. One pure sequence.</h2>
            </div>
            <div className="ry-pick">
              <div className="ry-pick-head"><span>Players</span><strong>{players}</strong></div>
              <div className="ry-grid">
                {PLAYERS.map((count) => (
                  <button key={count} type="button" className={count === players ? 'is-on' : ''} onClick={() => setPlayers(count)}>{count}</button>
                ))}
              </div>
            </div>
            <div className="ry-pick">
              <div className="ry-pick-head">
                <span>Point value</span>
                <strong>{pointValue === 0 ? 'Practice' : rupee(pointValue)}</strong>
              </div>
              <div className="ry-grid">
                {(config?.pointOptions || POINTS).map((value) => (
                  <button key={value} type="button" className={value === pointValue ? 'is-on' : ''} onClick={() => setPointValue(value)}>
                    {value === 0 ? 'Free' : rupee(value)}
                  </button>
                ))}
              </div>
              <p className="ry-note">
                {pointValue === 0 ? 'Practice. Nothing is staked.' : `Sit with at least ${rupee(need)}. A hand is capped at 80 points.`}
              </p>
              <p className="ry-note">Playable {rupee(config?.playableBalance ?? 0)}</p>
            </div>
            <button type="button" className="ry-go" disabled={busy || !config} onClick={() => run('/rummy/start', { pointValue, players })}>
              {busy ? 'Dealing…' : pointValue === 0 ? 'Lets Play' : `Deal · ${rupee(pointValue)}`}
            </button>
          </section>
        )}

        {match && (
          <section className="ry-table">
            <div className="ry-bar">
              <span>{pointValue === 0 ? 'Practice' : `${rupee(match.pointValue)} / point`}</span>
              <span>Wild {match.wildRank === 'A' && match.wildCard?.joker ? 'A' : match.wildRank}</span>
              <span className={seconds != null && seconds <= 10 ? 'is-low' : ''}>{seconds != null ? `${seconds}s` : ''}</span>
            </div>

            <div className="ry-seats">
              {match.players.filter((player) => !player.isYou).map((player) => (
                <div key={player.seat} className={`ry-seat${player.isTurn ? ' is-turn' : ''}${player.out ? ' is-out' : ''}`}>
                  <img src={getAvatarSrc({ avatar_url: player.avatarUrl })} alt="" />
                  <strong>{player.name}</strong>
                  <span>{player.out ? `${player.points} pts` : `${player.cards} cards`}</span>
                </div>
              ))}
            </div>

            <div className="ry-felt">
              <button type="button" className="ry-slot ry-slot-closed" disabled={busy || !(match.yourTurn && match.phase === 'pick')} onClick={() => pick('closed')} aria-label={`Closed deck, ${match.closedCount} cards`}>
                <span className="ry-back" />
              </button>
              <button type="button" className="ry-slot ry-slot-open" disabled={busy || !(match.yourTurn && match.phase === 'pick' && match.canPickOpen)} onClick={() => pick('open')} aria-label="Open deck">
                {match.openCard ? <CardFace card={match.openCard} /> : <span className="ry-empty">Open</span>}
              </button>
              <div className="ry-slot ry-slot-wild" aria-label="Wild card">
                <CardFace card={match.wildCard} />
              </div>
              {match.finishCard && (
                <div className="ry-slot ry-slot-finish" aria-label="Finish card">
                  <CardFace card={match.finishCard} />
                </div>
              )}
            </div>
            <p className="ry-piles">
              <span>Closed {match.closedCount}</span>
              <span>Open</span>
              <span>Wild</span>
              {match.finishCard && <span>Finish</span>}
            </p>

            <p className="ry-log">{match.log?.[match.log.length - 1] || ''}</p>

            {match.phase === 'toss' && (
              <div className="ry-toss">
                <h3>Toss</h3>
                <div className="ry-toss-row">
                  {match.toss.map((item) => (
                    <div key={item.seat} className={item.won ? 'is-won' : ''}>
                      <CardFace card={item.card} tiny />
                      <span>{item.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="ry-hand">
              {groups.map((group, index) => (
                <div key={`${group[0]?.id || index}`} className="ry-group">
                  {group.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      className={selected.includes(card.id) ? 'is-on' : ''}
                      onClick={() => toggle(card.id)}
                    >
                      <CardFace card={card} />
                      {isWildFace(card, match) && <i>W</i>}
                    </button>
                  ))}
                </div>
              ))}
            </div>

            <div className="ry-actions">
              {match.phase === 'pick' && match.yourTurn && (
                <button type="button" className="is-drop" disabled={busy} onClick={() => run('/rummy/drop')}>Drop</button>
              )}
              <button type="button" disabled={busy || selected.length < 2} onClick={groupSelected}>Group</button>
              <button type="button" disabled={busy} onClick={() => run('/rummy/arrange')}>Arrange</button>
              {yourDiscard && <button type="button" disabled={busy || selected.length !== 1} onClick={discard}>Discard</button>}
              {yourDiscard && <button type="button" className="is-show" disabled={busy || !match.canShow} onClick={declare}>Declare</button>}
              {match.phase === 'show' && match.declarer !== 0 && (
                <button type="button" className="is-show" disabled={busy} onClick={() => run('/rummy/show', { groups: idGroups() })}>Submit show</button>
              )}
            </div>

            {you && <p className="ry-you">You · {you.cards} cards{you.out ? ` · ${you.points} pts` : ''}</p>}

            {match.phase === 'finished' && match.result && (
              <div className="ry-result">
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
                <button type="button" className="ry-go" onClick={() => { setMatch(null); setError(''); }}>New table</button>
              </div>
            )}

            {inGame && <button type="button" className="ry-leave" onClick={() => setLeaveAsk(true)}>Leave table</button>}
          </section>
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
      </div>
    </SubPageShell>
  );
}

function isWildFace(card, match) {
  if (!card || !match) return false;
  return card.joker || card.rank === match.wildRank;
}
