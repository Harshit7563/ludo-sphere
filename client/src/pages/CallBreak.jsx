import { useCallback, useEffect, useRef, useState } from 'react';
import SubPageShell from '../components/SubPageShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';

const RULE_COPY = {
  lead: 'Your lead',
  follow: 'Follow suit',
  'must-beat': 'Play a higher card',
  trump: 'Spade required',
  overtrump: 'Higher spade',
  discard: 'Any card',
};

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

function nextDealSeat(seat) {
  return (seat + 3) % 4;
}

function PremiumShuffle({ dealer }) {
  const order = [];
  let seat = nextDealSeat(dealer ?? 0);
  for (let i = 0; i < 52; i += 1) {
    order.push(seat);
    seat = nextDealSeat(seat);
  }
  return (
    <div className="cb-shuffle" aria-hidden>
      <p className="cb-shuffle-label">Shuffling</p>
      <div className="cb-riffle">
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className="cb-back cb-riffle-card" style={{ '--i': i }} />
        ))}
      </div>
      {order.map((to, i) => (
        <span key={i} className={`cb-back cb-fly cb-fly-${to}`} style={{ '--i': i, '--n': i % 13 }} />
      ))}
    </div>
  );
}

function Seat({ player, seconds }) {
  const initial = (player.name || '?').trim().charAt(0).toUpperCase();
  const bid = player.bid == null ? '–' : player.bid;
  return (
    <div className={`cb-seat${player.isTurn ? ' is-turn' : ''}${player.isDealer ? ' is-dealer' : ''}`}>
      <span className="cb-avatar" aria-hidden>{initial}</span>
      <span className="cb-seat-name">{player.name}</span>
      <span className="cb-pips">
        <span>{player.tricks}</span>
        <span>{bid}</span>
      </span>
      <span className="cb-seat-total">{player.total}</span>
      {player.isTurn && seconds != null && <span className="cb-seconds">{seconds}</span>}
    </div>
  );
}

function ScoreSheet({ match, onContinue, busy, finalView }) {
  const rounds = match.history || [];
  return (
    <div className="cb-sheet">
      <p className="cb-sheet-kicker">{finalView ? 'Match score' : match.tieBreak ? 'Tie-break' : `Round ${match.round}`}</p>
      <div className="cb-sheet-table">
        <div className="cb-sheet-row cb-sheet-head">
          <span>Player</span>
          {rounds.map((round) => <span key={round.round}>R{round.round}</span>)}
          <span>Total</span>
        </div>
        {match.players.map((player) => (
          <div key={player.seat} className={`cb-sheet-row${player.isYou ? ' is-you' : ''}`}>
            <span>{player.isYou ? 'You' : player.name}</span>
            {rounds.map((round) => (
              <span key={round.round}>{round.rows.find((row) => row.seat === player.seat)?.score}</span>
            ))}
            <strong>{player.total}</strong>
          </div>
        ))}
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
  const { refreshUser } = useAuth();
  const [config, setConfig] = useState(null);
  const [match, setMatch] = useState(null);
  const [betAmount, setBetAmount] = useState(0);
  const [rounds, setRounds] = useState(5);
  const [bidPick, setBidPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [seconds, setSeconds] = useState(null);
  const [freshHand, setFreshHand] = useState(false);
  const [tableCards, setTableCards] = useState([]);
  const [thrownKey, setThrownKey] = useState('');
  const runRef = useRef(null);
  const prevPhase = useRef(null);
  const trickLen = useRef(0);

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
    if (previous === 'dealing' && match?.phase === 'bidding') {
      setFreshHand(true);
      const timer = setTimeout(() => setFreshHand(false), 900);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [match?.phase]);

  useEffect(() => {
    if (!match || match.phase === 'dealing' || match.phase === 'bidding') {
      trickLen.current = 0;
      setTableCards([]);
      return undefined;
    }
    const trick = match.trick || [];
    if (trick.length === 0 && trickLen.current > 0 && match.lastTrick?.cards?.length === 4) {
      const cards = match.lastTrick.cards;
      const last = cards[cards.length - 1];
      setTableCards(cards);
      setThrownKey(`${last.seat}-${last.card.id}`);
      trickLen.current = 0;
      const timer = setTimeout(() => setTableCards([]), 560);
      return () => clearTimeout(timer);
    }
    if (trick.length > trickLen.current && (trickLen.current > 0 || trick.length === 1)) {
      const last = trick[trick.length - 1];
      setThrownKey(`${last.seat}-${last.card.id}`);
    }
    trickLen.current = trick.length;
    setTableCards(trick);
    return undefined;
  }, [match?.phase, match?.trick, match?.lastTrick]);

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

  const start = () => run('/callbreak/start', { betAmount, rounds });
  const confirmBid = () => {
    if (bidPick == null) return;
    run('/callbreak/bid', { bid: bidPick }).then(() => setBidPick(null));
  };
  const playCard = (cardId) => run('/callbreak/play', { cardId });

  const you = match?.players?.find((player) => player.isYou);
  const seat = (id) => match?.players?.find((player) => player.seat === id);
  const yourTurn = match && match.turn === 0 && (match.phase === 'bidding' || match.phase === 'playing');
  const canPlay = match?.phase === 'playing' && yourTurn;
  const prize = payoutFor(betAmount, config);
  const calls = [];
  const minCall = config?.minCall || 1;
  const maxCall = config?.maxCall || 13;
  for (let value = minCall; value <= maxCall; value += 1) calls.push(value);
  const roundChoices = config?.roundsOptions || [1, 3, 5, 8];

  let resultTitle = 'Match complete';
  let resultCopy = 'Highest total takes the table.';
  if (match?.result?.forfeited) {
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
    <SubPageShell title="Call Break" className="page-callbreak">
      <div className="cb-shell">
        {error && <p className="cb-error">{error}</p>}

        {!match && (
          <section className="cb-lobby">
            <div className="cb-hero">
              <p className="cb-kicker">Spades are trump</p>
              <h2>Call Break</h2>
              <p>4 players. 13 cards. Bid the tricks you will win, then play 5 rounds.</p>
            </div>

            <div className="cb-rules">
              <span>Follow suit. If you can beat the card on the table, you must.</span>
              <span>No suit in hand means a spade. No spade means any card.</span>
              <span>Make the bid for those points, plus 0.1 each extra trick. Miss it and the bid is minus.</span>
              <span>A bid of 8 or more, if made, scores 13. Highest total wins.</span>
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

        {match && (
          <section className="cb-table-wrap">
            <div className="cb-table-bar">
              <span>{match.tieBreak ? 'Tie-break' : `Round ${match.round}/${match.roundsTotal}`}</span>
              <span className="cb-trump">♠ Trump</span>
              <span>{yourTurn && seconds != null ? `${seconds}s` : match.betAmount > 0 ? rupee(match.betAmount) : 'Practice'}</span>
            </div>

            <div className="cb-felt">
              <span className="cb-watermark" aria-hidden>♠</span>
              {seat(2) && <div className="cb-pos cb-pos-top"><Seat player={seat(2)} seconds={seconds} /></div>}
              {seat(1) && <div className="cb-pos cb-pos-left"><Seat player={seat(1)} seconds={seconds} /></div>}
              {seat(3) && <div className="cb-pos cb-pos-right"><Seat player={seat(3)} seconds={seconds} /></div>}

              {match.phase === 'dealing' && <PremiumShuffle dealer={match.dealer} />}

              <div className="cb-trick">
                {tableCards.length === 0 && match.phase === 'playing' && (
                  <span className="cb-trick-empty">{yourTurn ? 'Your lead' : 'Waiting'}</span>
                )}
                {match.phase === 'bidding' && !yourTurn && (
                  <span className="cb-trick-empty">Bidding</span>
                )}
                {tableCards.map((play) => {
                  const key = `${play.seat}-${play.card.id}`;
                  return (
                    <div key={key} className={`cb-trick-card cb-trick-seat-${play.seat}`}>
                      <div className={thrownKey === key ? 'cb-toss' : ''}>
                        <PlayingCard card={play.card} small disabled />
                      </div>
                    </div>
                  );
                })}
              </div>

              {match.phase === 'bidding' && yourTurn && (
                <div className="cb-bidpad">
                  <p>Place your bid</p>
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

              {match.phase === 'roundEnd' && (
                <ScoreSheet match={match} busy={busy} onContinue={() => run('/callbreak/next')} />
              )}

              {match.phase === 'finished' && (
                <div className={`cb-result cb-result--${match.result?.outcome || 'loss'}`}>
                  <h2>{resultTitle}</h2>
                  <p>{resultCopy}</p>
                  <ScoreSheet match={match} finalView />
                  <button type="button" className="cb-start" disabled={busy} onClick={start}>
                    {busy ? 'Dealing…' : 'Play again'}
                  </button>
                </div>
              )}
            </div>

            <p className="cb-log">
              {match.phase === 'dealing' ? 'Shuffling the deck' : canPlay ? (RULE_COPY[match.rule] || match.ruleHint) : match.log[match.log.length - 1]}
            </p>

            {you && match.phase !== 'finished' && (
              <div className={`cb-you${yourTurn ? ' is-turn' : ''}`}>
                <span>You{you.isDealer ? ' · Dealer' : ''}</span>
                <strong>
                  {you.bid == null ? 'Bid —' : `${you.tricks}/${you.bid}`}
                  {' · '}
                  {you.total}
                </strong>
                {yourTurn && seconds != null && <em>{seconds}s</em>}
              </div>
            )}

            {match.phase !== 'finished' && match.phase !== 'roundEnd' && match.phase !== 'dealing' && (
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

            {match.phase !== 'finished' && (
              leaveAsk ? (
                <div className="cb-leave">
                  <p>Leave the table? The entry is not returned.</p>
                  <button type="button" className="cb-leave-stay" onClick={() => setLeaveAsk(false)}>Stay</button>
                  <button type="button" className="cb-leave-go" disabled={busy} onClick={() => run('/callbreak/leave')}>Leave</button>
                </div>
              ) : (
                <button type="button" className="cb-leave-link" onClick={() => setLeaveAsk(true)}>Leave table</button>
              )
            )}
          </section>
        )}
      </div>
    </SubPageShell>
  );
}
