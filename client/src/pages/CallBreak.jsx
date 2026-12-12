import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import SubPageShell from '../components/SubPageShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { soundEngine } from '../audio/soundEngine';
import GameSoundToggle from '../components/GameSoundToggle';
import { useSound } from '../context/SoundContext';
import { getAvatarSrc, KFP_AVATARS } from '../data/kungFuPandaAvatars';

const RULE_COPY = {
  lead: 'Your lead',
  follow: 'Follow suit',
  'must-beat': 'Play a higher card',
  trump: 'Spade required',
  overtrump: 'Higher spade',
  discard: 'Any card',
};

function DealLoading() {
  return (
    <div className="cb-load">
      <p>Call Break</p>
      <h2>13 cards</h2>
      <div className="cb-load-riffle" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className="cb-back" style={{ '--i': i }} />
        ))}
      </div>
      <strong>Dealing…</strong>
    </div>
  );
}

function rupee(amount) {
  const value = Number(amount) || 0;
  return value % 1 === 0 ? `₹${value}` : `₹${value.toFixed(2)}`;
}

function payoutFor(bet, config) {
  const stake = Number(bet) || 0;
  if (!stake) return 0;
  const multiplier = config?.winMultiplier ?? 2;
  const commission = config?.commissionRate ?? 5;
  return Math.round(stake * multiplier * (1 - commission / 100) * 100) / 100;
}

function PlayingCard({ card, small, dim, playable, suitStart, disabled, onClick, style }) {
  const className = [
    'cb-card',
    card.red ? 'is-red' : '',
    small ? 'is-small' : '',
    dim ? 'is-dim' : '',
    playable ? 'is-playable' : '',
    suitStart ? 'is-suit-start' : '',
  ].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      className={className}
      style={style}
      disabled={disabled}
      onClick={onClick}
      aria-label={`${card.rank} of ${card.symbol}`}
    >
      <span className="cb-card-corner">
        <span className="cb-card-rank">{card.rank}</span>
        <span className="cb-card-suit">{card.symbol}</span>
      </span>
      <span className="cb-card-center">{card.symbol}</span>
      <span className="cb-card-corner cb-card-corner-br">
        <span className="cb-card-rank">{card.rank}</span>
        <span className="cb-card-suit">{card.symbol}</span>
      </span>
    </button>
  );
}

function seatAvatar(player) {
  if (player.avatarUrl) return getAvatarSrc({ avatar_url: player.avatarUrl });
  let n = player.seat || 0;
  const name = player.name || '';
  for (let i = 0; i < name.length; i += 1) n = (n * 33 + name.charCodeAt(i)) >>> 0;
  return KFP_AVATARS[n % KFP_AVATARS.length].src;
}

function SoundToggle() {
  const { enabled, toggleSound } = useSound();
  const flip = () => {
    const next = toggleSound();
    if (next) soundEngine.play('uiTap', { volume: 0.7 });
  };
  return (
    <button
      type="button"
      className={`cb-sound-row${enabled ? ' is-on' : ''}`}
      onClick={flip}
      aria-pressed={enabled}
    >
      <span>{enabled ? 'Sound on' : 'Sound off'}</span>
      <span className="cb-sound-switch" aria-hidden><span /></span>
    </button>
  );
}

function Seat({ player, seconds, taking, side = 'top' }) {
  const bid = player.bid == null ? '–' : player.bid;
  return (
    <div className={`cb-seat is-${side}${player.isTurn ? ' is-turn' : ''}${player.isDealer ? ' is-dealer' : ''}${taking ? ' is-taking' : ''}`}>
      <div className="cb-seat-plate">
        <span className="cb-avatar" aria-hidden>
          <img src={seatAvatar(player)} alt="" />
          {player.isDealer && <i>D</i>}
        </span>
        <span className="cb-seat-meta">
          <span className="cb-seat-name">{player.name}</span>
          <span className="cb-pips">
            <span>{player.tricks}/{bid}</span>
          </span>
          <span className="cb-seat-total">{player.total} pts</span>
          {player.isTurn && seconds != null && <span className={`cb-seconds${seconds <= 10 ? ' is-low' : ''}`}>{seconds}s</span>}
        </span>
      </div>
      <div className="cb-fan" aria-hidden>
        <span className="cb-back" />
        <span className="cb-back" />
        <span className="cb-back" />
      </div>
    </div>
  );
}

function pointsLabel(score) {
  const text = score == null || score === '' ? '0' : String(score);
  if (text.startsWith('-') || text === '0') return text;
  return `+${text}`;
}

function ScoreSheet({ match, onContinue, busy, finalView }) {
  const rounds = match.history || [];
  const latest = rounds[rounds.length - 1];
  const players = [...(match.players || [])].sort((a, b) => {
    if (finalView) return Number(b.total) - Number(a.total);
    if (a.isYou) return -1;
    if (b.isYou) return 1;
    return a.seat - b.seat;
  });
  const best = players.reduce((max, player) => Math.max(max, Number(player.total)), Number.NEGATIVE_INFINITY);
  const loneLeader = players.filter((player) => Number(player.total) === best).length === 1;
  return (
    <div className="cb-sheet">
      <p className="cb-sheet-kicker">{finalView ? 'Points' : match.tieBreak ? 'Tie-break points' : `Round ${match.round} points`}</p>
      <div className="cb-score-list">
        {players.map((player) => {
          const row = latest?.rows.find((item) => item.seat === player.seat);
          const leading = !finalView && loneLeader && Number(player.total) === best;
          const winner = finalView && match.result?.winnerSeat === player.seat;
          return (
            <div key={player.seat} className={`cb-score${player.isYou ? ' is-you' : ''}${winner ? ' is-winner' : ''}`}>
              <div className="cb-score-top">
                <span>{player.isYou ? 'You' : player.name}{winner ? ' · Won' : ''}</span>
                <strong>{player.total} pts</strong>
              </div>
              {row && (
                <p>Bid {row.bid} · tricks {row.tricks} · made {pointsLabel(row.score)}</p>
              )}
              {finalView && rounds.length > 0 && (
                <div className="cb-score-rounds">
                  {rounds.map((round) => {
                    const item = round.rows.find((entry) => entry.seat === player.seat);
                    return <span key={round.round}>R{round.round} {pointsLabel(item?.score)}</span>;
                  })}
                </div>
              )}
              {!finalView && leading && <em>Leading</em>}
            </div>
          );
        })}
      </div>
      {!finalView && (
        <button type="button" className="cb-start" disabled={busy} onClick={onContinue}>
          {match.continueAs === 'finish' ? 'See result' : match.continueAs === 'tiebreak' ? 'Play tie-break' : 'Next round'}
        </button>
      )}
    </div>
  );
}

export default function CallBreak() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [config, setConfig] = useState(null);
  const [match, setMatch] = useState(null);
  const [betAmount, setBetAmount] = useState(0);
  const [rounds, setRounds] = useState(5);
  const [bidPick, setBidPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [seconds, setSeconds] = useState(null);
  const [freshHand, setFreshHand] = useState(false);
  const [opening, setOpening] = useState(false);
  const [tableCards, setTableCards] = useState([]);
  const [thrownKey, setThrownKey] = useState('');
  const [collectSeat, setCollectSeat] = useState(null);
  const [holdingTrick, setHoldingTrick] = useState(false);
  const runRef = useRef(null);
  const prevPhase = useRef(null);
  const trickLen = useRef(0);
  const holdTrick = useRef(false);
  const latestTrick = useRef([]);
  const collectTimers = useRef({ land: 0, done: 0 });

  const load = useCallback(async () => {
    const cfg = await api('/callbreak/config');
    setConfig(cfg);
    setMatch(cfg.match || null);
    if (cfg.betOptions?.length) {
      setBetAmount((prev) => (cfg.betOptions.includes(prev) ? prev : cfg.betOptions[0]));
    }
    if (cfg.defaultRounds) setRounds((prev) => prev || cfg.defaultRounds);
  }, []);

  const run = useCallback(async (path, body = {}, quiet = false) => {
    setBusy(true);
    if (!quiet) setError('');
    try {
      const data = await api(path, { method: 'POST', body: JSON.stringify(body) });
      setMatch(data.match);
      if (data.balance != null) refreshUser();
      return data;
    } catch (err) {
      if (!quiet) setError(err.message || 'Something went wrong');
      return null;
    } finally {
      setBusy(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    runRef.current = run;
  }, [run]);

  useEffect(() => {
    load().catch((err) => setError(err.message || 'Could not load Call Break'));
  }, [load]);

  useEffect(() => {
    setBidPick(null);
    setLeaveAsk(false);
  }, [match?.round, match?.phase]);

  useEffect(() => {
    const previous = prevPhase.current;
    prevPhase.current = match?.phase || null;
    if (match && match.phase !== 'dealing') setOpening(false);
    if (previous === 'dealing' && match?.phase === 'bidding') {
      setFreshHand(true);
      const timer = setTimeout(() => setFreshHand(false), 900);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [match?.phase]);

  latestTrick.current = match?.trick || [];

  useLayoutEffect(() => {
    if (!match || match.phase === 'dealing' || match.phase === 'bidding') {
      window.clearTimeout(collectTimers.current.land);
      window.clearTimeout(collectTimers.current.done);
      if (holdTrick.current || trickLen.current !== 0) {
        holdTrick.current = false;
        trickLen.current = 0;
        setHoldingTrick(false);
        setCollectSeat(null);
        setTableCards([]);
      }
      return undefined;
    }
    const trick = match.trick || [];
    if (!holdTrick.current && trick.length === 0 && trickLen.current > 0 && match.lastTrick?.cards?.length === 4) {
      const cards = match.lastTrick.cards;
      const last = cards[cards.length - 1];
      const winner = match.lastTrick.winnerSeat;
      setTableCards(cards);
      setThrownKey(`${last.seat}-${last.card.id}`);
      setCollectSeat(null);
      setHoldingTrick(true);
      trickLen.current = 0;
      holdTrick.current = true;
      window.clearTimeout(collectTimers.current.land);
      window.clearTimeout(collectTimers.current.done);
      collectTimers.current.land = window.setTimeout(() => setCollectSeat(winner), 500);
      collectTimers.current.done = window.setTimeout(() => {
        holdTrick.current = false;
        setHoldingTrick(false);
        setCollectSeat(null);
        const pending = latestTrick.current || [];
        trickLen.current = pending.length;
        setTableCards(pending);
        if (pending.length === 1) {
          const card = pending[0];
          setThrownKey(`${card.seat}-${card.card.id}`);
        } else {
          setThrownKey('');
        }
      }, 1160);
      return undefined;
    }
    if (holdTrick.current) {
      trickLen.current = trick.length;
      return undefined;
    }
    if (trick.length > trickLen.current && (trickLen.current > 0 || trick.length === 1)) {
      const last = trick[trick.length - 1];
      setThrownKey(`${last.seat}-${last.card.id}`);
    }
    trickLen.current = trick.length;
    setTableCards(trick);
    return undefined;
  }, [match?.phase, match?.trick, match?.lastTrick]);

  useEffect(() => () => {
    window.clearTimeout(collectTimers.current.land);
    window.clearTimeout(collectTimers.current.done);
  }, []);

  useEffect(() => {
    if (match?.phase !== 'dealing') return undefined;
    soundEngine.play('cardShuffle');
  }, [match?.id, match?.round, match?.phase]);

  useEffect(() => {
    if (match?.phase !== 'finished' || !match.result?.outcome) return;
    if (match.result.outcome === 'win') soundEngine.play('win');
    else if (match.result.outcome === 'loss') soundEngine.play('lose');
    else soundEngine.play('coinLand');
  }, [match?.id, match?.phase, match?.result?.outcome]);

  useEffect(() => {
    if (!thrownKey) return undefined;
    const timer = setTimeout(() => soundEngine.play('cardPlace'), 260);
    return () => clearTimeout(timer);
  }, [thrownKey]);

  useEffect(() => {
    if (collectSeat == null) return undefined;
    soundEngine.play('cardPick');
    const timer = setTimeout(() => soundEngine.play('cardDrop'), 420);
    return () => clearTimeout(timer);
  }, [collectSeat]);

  useEffect(() => {
    if (match?.phase !== 'dealing') return undefined;
    const wait = Math.max(700, Number(match.dealLeftMs) || 0);
    let retry;
    const timer = setTimeout(async () => {
      const data = await runRef.current?.('/callbreak/shuffle-done', {}, true);
      if (!data) retry = setTimeout(() => runRef.current?.('/callbreak/shuffle-done', {}, true), 700);
    }, wait);
    return () => {
      clearTimeout(timer);
      clearTimeout(retry);
    };
  }, [match?.id, match?.round, match?.phase]);

  useEffect(() => {
    if (!match) return undefined;
    if (match.turn === 0 || match.turn == null) return undefined;
    if (match.phase !== 'bidding' && match.phase !== 'playing') return undefined;
    const timer = setTimeout(() => {
      runRef.current?.('/callbreak/step', {}, true);
    }, 700);
    return () => clearTimeout(timer);
  }, [match]);

  useEffect(() => {
    if (!match || match.turn !== 0 || match.turnLeftMs == null) {
      setSeconds(null);
      return undefined;
    }
    const endsAt = Date.now() + Number(match.turnLeftMs);
    let fired = false;
    const tick = () => {
      const remain = endsAt - Date.now();
      setSeconds(Math.max(0, Math.ceil(remain / 1000)));
      if (remain <= 0 && !fired) {
        fired = true;
        runRef.current?.('/callbreak/timeout', {}, true);
      }
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [match?.id, match?.phase, match?.turn, match?.turnLeftMs, match?.tricksPlayed, match?.round]);

  useEffect(() => {
    if (holdingTrick || !match || match.phase !== 'playing' || match.turn !== 0) return undefined;
    if (match.yourHand?.length !== 1) return undefined;
    const card = match.yourHand[0];
    if (!match.legalCardIds?.includes(card.id)) return undefined;
    const timer = setTimeout(() => {
      runRef.current?.('/callbreak/play', { cardId: card.id }, true);
    }, 420);
    return () => clearTimeout(timer);
  }, [holdingTrick, match]);

  const start = async () => {
    soundEngine.unlock();
    setOpening(true);
    const data = await run('/callbreak/start', { betAmount, rounds });
    if (!data) setOpening(false);
  };
  const confirmBid = () => {
    if (bidPick == null) return;
    run('/callbreak/bid', { bid: bidPick }).then(() => setBidPick(null));
  };
  const playCard = (cardId) => {
    soundEngine.unlock();
    soundEngine.play('cardTap');
    run('/callbreak/play', { cardId });
  };
  const inGame = Boolean(match && match.phase !== 'finished');
  const loading = opening || match?.phase === 'dealing';
  const goBack = () => {
    if (inGame) {
      setLeaveAsk(true);
      return;
    }
    navigate(-1);
  };
  const confirmExit = async () => {
    const data = await run('/callbreak/leave');
    if (data) navigate(-1);
  };

  const you = match?.players?.find((player) => player.isYou);
  const seat = (id) => match?.players?.find((player) => player.seat === id);
  const yourTurn = match && match.turn === 0 && (match.phase === 'bidding' || match.phase === 'playing');
  const caller = match?.players?.find((player) => player.isTurn);
  const canPlay = match?.phase === 'playing' && yourTurn && !holdingTrick;
  const prize = payoutFor(betAmount, config);
  const calls = [];
  const minCall = config?.minCall || 1;
  const maxCall = config?.maxCall || 13;
  for (let value = minCall; value <= maxCall; value += 1) calls.push(value);
  const roundChoices = config?.roundsOptions || [1, 3, 5, 8];

  let resultTitle = 'Match complete';
  let resultCopy = 'Highest total takes the table.';
  if (match?.result?.timedOut) {
    resultTitle = 'You are out';
    resultCopy = '30 seconds passed and no card was played. You are out of this game.';
  } else if (match?.result?.forfeited) {
    resultTitle = 'You left the table';
    resultCopy = match.betAmount > 0 ? `${rupee(match.betAmount)} entry stays lost` : 'Practice match closed.';
  } else if (match?.result?.outcome === 'win') {
    resultTitle = 'You won the table';
    resultCopy = match.betAmount > 0 ? `${rupee(match.result.payout)} added to your wallet` : 'Practice match. Nothing was staked.';
  } else if (match?.result?.outcome === 'tie') {
    resultTitle = 'Tied for the top';
    resultCopy = match.betAmount > 0 ? `${rupee(match.result.payout)} entry refunded` : 'Practice match ended level.';
  } else if (match?.result?.outcome === 'loss') {
    resultTitle = match.result.winnerName ? `${match.result.winnerName} won` : 'You finished behind';
    resultCopy = match.betAmount > 0 ? `${rupee(match.betAmount)} entry is lost` : 'Practice match. Call a tighter hand next time.';
  }

  return (
    <SubPageShell
      d1
      title="Call Break"
      className="page-callbreak"
      onBack={goBack}
      end={(
        <>
        <button type="button" className="cb-settings" aria-label="Settings" onClick={() => setSettingsOpen(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
            <path
              fill="currentColor"
              fillRule="evenodd"
              d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.478.478 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 15.6 12 3.6 3.6 0 0 1 12 15.6z"
            />
          </svg>
        </button>
        <GameSoundToggle />
        </>
      )}
    >
      <div className="cb-shell" onPointerDown={() => soundEngine.unlock()}>
        {error && <p className="cb-error">{error}</p>}

        {!match && !opening && (
          <section className="cb-lobby">
            <div className="cb-hero">
              <p className="cb-kicker">Spades are trump</p>
              <h2>Call Break</h2>
              <p>4 players. 13 cards. Bid the tricks you will win, then play 5 rounds.</p>
            </div>
            <div className="cb-stake">
              <div className="cb-stake-head">
                <span>Rounds</span>
                <strong>{rounds} {rounds === 1 ? 'round' : 'rounds'}</strong>
              </div>
              <div className="cb-stake-grid">
                {roundChoices.map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={count === rounds ? 'is-on' : ''}
                    onClick={() => setRounds(count)}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            <div className="cb-stake">
              <div className="cb-stake-head">
                <span>Table</span>
                <strong>{betAmount === 0 ? 'Practice' : `Win ${rupee(prize)}`}</strong>
              </div>
              <div className="cb-stake-grid">
                {(config?.betOptions || [0, 10, 25, 50, 100]).map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    className={amount === betAmount ? 'is-on' : ''}
                    onClick={() => setBetAmount(amount)}
                  >
                    {amount === 0 ? 'Free' : `₹${amount}`}
                  </button>
                ))}
              </div>
              <p className="cb-balance">Playable {rupee(config?.playableBalance ?? 0)}</p>
            </div>

            <button type="button" className="cb-start" disabled={busy || !config} onClick={start}>
              {busy ? 'Dealing…' : betAmount === 0 ? 'Lets Play' : `Deal · ${rupee(betAmount)}`}
            </button>
          </section>
        )}

        {(opening || match) && createPortal(
          <div className="cb-live" onPointerDown={() => soundEngine.unlock()}>
            {loading || !match ? <DealLoading /> : (
          <section className="cb-table-wrap">
            <header className="cb-live-bar">
              <button
                type="button"
                className="cb-live-exit"
                aria-label="Leave table"
                onClick={() => (match.phase === 'finished' ? (setMatch(null), setOpening(false), setError('')) : setLeaveAsk(true))}
              >
                ←
              </button>
              <div className="cb-live-title">
                <strong>Call Break</strong>
                <span>{match.tieBreak ? 'Tie-break' : `Round ${match.round}/${match.roundsTotal}`}</span>
              </div>
              <span className="cb-pill">♠ Trump</span>
              {yourTurn && seconds != null && (
                <span className={`cb-pill${seconds <= 10 ? ' is-low' : ''}`}>{seconds}s</span>
              )}
              <GameSoundToggle />
            </header>

            <div className="cb-stage">
            <div className="cb-rail">
            <div className="cb-felt">
              <span className="cb-watermark" aria-hidden>♠</span>

              <div className={`cb-trick${collectSeat != null ? ` is-collect is-collect-${collectSeat}` : ''}`}>
                {tableCards.length === 0 && match.phase === 'playing' && (
                  <span className="cb-trick-empty">{yourTurn ? 'Your lead' : 'Waiting'}</span>
                )}
                {match.phase === 'bidding' && !yourTurn && (
                  <span className="cb-trick-empty">{caller ? `${caller.name} to call` : 'Bidding'}</span>
                )}
                {tableCards.map((play) => {
                  const key = `${play.seat}-${play.card.id}`;
                  return (
                    <div key={key} className={`cb-trick-card cb-trick-seat-${play.seat}`}>
                      <div className={thrownKey === key ? 'cb-toss' : ''}>
                        <div className={collectSeat != null ? 'cb-take' : ''}>
                          <PlayingCard card={play.card} small disabled />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
              {seat(2) && <div className="cb-pos cb-pos-top"><Seat player={seat(2)} seconds={seconds} taking={collectSeat === 2} side="top" /></div>}
              {seat(1) && <div className="cb-pos cb-pos-left"><Seat player={seat(1)} seconds={seconds} taking={collectSeat === 1} side="left" /></div>}
              {seat(3) && <div className="cb-pos cb-pos-right"><Seat player={seat(3)} seconds={seconds} taking={collectSeat === 3} side="right" /></div>}
            </div>
            </div>

            <div className="cb-dock">
            <p className="cb-log">
              {canPlay ? (RULE_COPY[match.rule] || match.ruleHint) : (match.log[match.log.length - 1] || 'Call Break')}
            </p>

            {you && match.phase !== 'finished' && (
              <div className={`cb-you${yourTurn ? ' is-turn' : ''}${collectSeat === 0 ? ' is-taking' : ''}`}>
                <span>You{you.isDealer ? ' · Dealer' : ''}</span>
                <strong>
                  {you.bid == null ? 'Bid —' : `${you.tricks}/${you.bid} tricks`}
                  {' · '}
                  {you.total} pts
                </strong>
              </div>
            )}

            {match.phase !== 'finished' && match.phase !== 'roundEnd' && (
              <div className={`cb-fan${freshHand ? ' is-fresh' : ''}`} role="list">
                {match.yourHand.map((card, index) => {
                  const legal = match.legalCardIds.includes(card.id);
                  const playable = canPlay && legal;
                  const suitStart = index > 0 && match.yourHand[index - 1].suit !== card.suit;
                  return (
                    <PlayingCard
                      key={card.id}
                      card={card}
                      dim={canPlay && !legal}
                      playable={playable}
                      suitStart={suitStart}
                      disabled={!playable || busy}
                      onClick={() => playCard(card.id)}
                      style={{ '--i': index, zIndex: playable ? 30 : index + 1 }}
                    />
                  );
                })}
              </div>
            )}

            {match.phase === 'bidding' && yourTurn && (
              <div className="cb-bidpad">
                <div className="cb-calls">
                  {calls.map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={bidPick === value ? 'is-on' : ''}
                      disabled={busy}
                      onClick={() => setBidPick(value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                <button type="button" className="cb-confirm" disabled={busy || bidPick == null} onClick={confirmBid}>
                  {bidPick == null ? 'Confirm' : `Confirm ${bidPick}`}
                </button>
              </div>
            )}
            </div>

            {(match.phase === 'roundEnd' && !holdingTrick) || match.phase === 'finished' ? (
              <div className="cb-overlay">
                {match.phase === 'roundEnd' ? (
                  <ScoreSheet match={match} busy={busy} onContinue={() => run('/callbreak/next')} />
                ) : (
                  <div className={`cb-result cb-result--${match.result?.outcome || 'loss'}${match.result?.timedOut ? ' cb-result--out' : ''}`}>
                    <p className="cb-sheet-kicker">{match.result?.timedOut ? 'Out' : match.result?.outcome === 'win' ? 'You won' : match.result?.outcome === 'tie' ? 'Tie' : 'Result'}</p>
                    <h2>{resultTitle}</h2>
                    {you && <p className="cb-result-points">{you.total} points</p>}
                    <p>{resultCopy}</p>
                    <ScoreSheet match={match} finalView />
                    <button type="button" className="cb-start" disabled={busy} onClick={start}>
                      {busy ? 'Dealing…' : 'Play again'}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </section>
            )}
            {leaveAsk && inGame && match && (
              <div className="cb-exit">
                <div className="cb-exit-card">
                  <p className="cb-sheet-kicker">Exit</p>
                  <h2>Leave this table?</h2>
                  <p>{match.betAmount > 0 ? 'You will be out. The entry is not returned.' : 'You will be out of this game.'}</p>
                  <div className="cb-leave">
                    <button type="button" className="cb-leave-stay" onClick={() => setLeaveAsk(false)}>Stay</button>
                    <button type="button" className="cb-leave-go" disabled={busy} onClick={confirmExit}>Exit</button>
                  </div>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
        {settingsOpen && !match && !opening && (
          <div className="cb-exit" onClick={() => setSettingsOpen(false)}>
            <div className="cb-exit-card cb-settings-card" role="dialog" aria-label="Settings" onClick={(event) => event.stopPropagation()}>
              <p className="cb-sheet-kicker">Settings</p>
              <h2>Sound</h2>
              <SoundToggle />
            </div>
          </div>
        )}
      </div>
    </SubPageShell>
  );
}
