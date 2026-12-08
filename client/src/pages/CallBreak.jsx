import { useCallback, useEffect, useState } from 'react';
import SubPageShell from '../components/SubPageShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';

const CALLS = [1, 2, 3, 4, 5, 6, 7, 8];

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

function PlayingCard({ card, small, dim, disabled, selected, onClick, style }) {
  return (
    <button
      type="button"
      className={`cb-card${card.red ? ' is-red' : ''}${small ? ' is-small' : ''}${dim ? ' is-dim' : ''}${selected ? ' is-selected' : ''}`}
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
    </button>
  );
}

function Seat({ player }) {
  return (
    <div className={`cb-seat${player.isTurn ? ' is-turn' : ''}${player.isYou ? ' is-you' : ''}`}>
      <span className="cb-seat-name">{player.isYou ? 'You' : player.name}</span>
      <span className="cb-seat-meta">
        {player.bid == null ? 'Calling' : `Call ${player.bid}`}
        {' · '}
        {player.tricks} tricks
      </span>
      {player.score != null && <span className="cb-seat-score">{player.score}</span>}
    </div>
  );
}

export default function CallBreak() {
  const { refreshUser } = useAuth();
  const [config, setConfig] = useState(null);
  const [match, setMatch] = useState(null);
  const [betAmount, setBetAmount] = useState(0);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const cfg = await api('/callbreak/config');
    setConfig(cfg);
    setMatch(cfg.match || null);
    if (cfg.betOptions?.length) {
      setBetAmount((prev) => (cfg.betOptions.includes(prev) ? prev : cfg.betOptions[0]));
    }
  }, []);

  useEffect(() => {
    load().catch((err) => setError(err.message || 'Could not load Call Break'));
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    const stillLegal = match?.legalCardIds?.includes(selected);
    if (!stillLegal) setSelected(null);
  }, [match, selected]);

  async function run(path, body) {
    setBusy(true);
    setError('');
    try {
      const data = await api(path, { method: 'POST', body: JSON.stringify(body) });
      setMatch(data.match);
      setSelected(null);
      if (data.balance != null) refreshUser();
      return data;
    } catch (err) {
      setError(err.message || 'Something went wrong');
      return null;
    } finally {
      setBusy(false);
    }
  }

  const start = () => run('/callbreak/start', { betAmount });
  const bid = (value) => run('/callbreak/bid', { bid: value });
  const playSelected = () => {
    if (!selected) return;
    run('/callbreak/play', { cardId: selected });
  };

  const you = match?.players?.find((player) => player.isYou);
  const opponents = {
    left: match?.players?.find((player) => player.seat === 1),
    top: match?.players?.find((player) => player.seat === 2),
    right: match?.players?.find((player) => player.seat === 3),
  };
  const yourTurn = match && match.turn === 0 && match.phase !== 'finished';
  const canPlay = match?.phase === 'playing' && yourTurn;
  const prize = payoutFor(betAmount, config);
  const selectedCard = match?.yourHand?.find((card) => card.id === selected);

  let resultTitle = 'Hand complete';
  let resultCopy = 'Highest score wins the table.';
  if (match?.result?.outcome === 'win') {
    resultTitle = 'You won the table';
    resultCopy = match.betAmount > 0 ? `${rupee(match.result.payout)} added to your wallet` : 'Practice hand. Nothing was staked.';
  } else if (match?.result?.outcome === 'tie') {
    resultTitle = 'Tied for the top';
    resultCopy = match.betAmount > 0 ? `${rupee(match.result.payout)} entry refunded` : 'Practice hand ended level.';
  } else if (match?.result?.outcome === 'loss') {
    resultTitle = match.result.winnerName ? `${match.result.winnerName} won` : 'You finished behind';
    resultCopy = match.betAmount > 0 ? `${rupee(match.betAmount)} entry is lost` : 'Practice hand. Try another call.';
  }

  return (
    <SubPageShell title="Call Break" className="page-callbreak">
      <div className="cb-shell">
        {error && <p className="cb-error">{error}</p>}

        {!match && (
          <section className="cb-lobby">
            <div className="cb-hero">
              <span className="cb-hero-suit" aria-hidden>♠</span>
              <div>
                <p className="cb-kicker">Spades are trump</p>
                <h2>Call your tricks</h2>
                <p>13 cards. Call 1–8. Make the call, then beat three players on score.</p>
              </div>
            </div>

            <div className="cb-rules">
              <span>Follow suit when you can</span>
              <span>Made call scores the call + 0.1 per extra trick</span>
              <span>Miss it and the call becomes minus points</span>
              <span>Highest score takes the table. A tie refunds the entry</span>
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
              <p className="cb-balance">
                Playable {rupee(config?.playableBalance ?? 0)}
              </p>
            </div>

            <button type="button" className="cb-start" disabled={busy || !config} onClick={start}>
              {busy ? 'Dealing…' : betAmount === 0 ? 'Deal practice hand' : `Deal · ${rupee(betAmount)}`}
            </button>
          </section>
        )}

        {match && (
          <section className="cb-table-wrap">
            <div className="cb-table-bar">
              <span>Trick {match.trickNumber}/13</span>
              <span className="cb-trump">♠ Trump</span>
              <span>{match.betAmount > 0 ? rupee(match.betAmount) : 'Practice'}</span>
            </div>

            <div className="cb-table">
              {opponents.top && <div className="cb-pos cb-pos-top"><Seat player={opponents.top} /></div>}
              {opponents.left && <div className="cb-pos cb-pos-left"><Seat player={opponents.left} /></div>}
              {opponents.right && <div className="cb-pos cb-pos-right"><Seat player={opponents.right} /></div>}

              <div className="cb-trick">
                {match.trick.length === 0 && match.phase === 'playing' && (
                  <span className="cb-trick-empty">{yourTurn ? 'Your lead' : 'Waiting'}</span>
                )}
                {match.trick.map((play) => (
                  <div key={`${play.seat}-${play.card.id}`} className={`cb-trick-card cb-trick-seat-${play.seat}`}>
                    <PlayingCard card={play.card} small disabled />
                  </div>
                ))}
              </div>
            </div>

            <p className="cb-log">{match.log[match.log.length - 1]}</p>

            {you && (
              <div className={`cb-you${yourTurn ? ' is-turn' : ''}`}>
                <span>You</span>
                <strong>
                  {you.bid == null ? 'Your call' : `Call ${you.bid}`}
                  {' · '}
                  {you.tricks} tricks
                </strong>
              </div>
            )}

            {match.phase !== 'finished' && (
              <div className="cb-hand" role="list">
                {match.yourHand.map((card, index) => {
                  const legal = match.legalCardIds.includes(card.id);
                  return (
                    <PlayingCard
                      key={card.id}
                      card={card}
                      dim={canPlay && !legal}
                      disabled={!canPlay || (canPlay && !legal) || busy}
                      selected={selected === card.id}
                      onClick={() => setSelected(card.id)}
                      style={{ zIndex: selected === card.id ? 30 : index + 1 }}
                    />
                  );
                })}
              </div>
            )}

            {match.phase === 'bidding' && yourTurn && (
              <div className="cb-action">
                <p>How many tricks will you win?</p>
                <div className="cb-calls">
                  {CALLS.map((value) => (
                    <button key={value} type="button" disabled={busy} onClick={() => bid(value)}>
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {canPlay && (
              <div className="cb-action">
                {match.leadSymbol && match.legalCardIds.length < match.yourHand.length && (
                  <p>Follow {match.leadSymbol}</p>
                )}
                {!match.leadSymbol && <p>Tap a card, then play it.</p>}
                <button type="button" className="cb-start" disabled={!selectedCard || busy} onClick={playSelected}>
                  {selectedCard ? `Play ${selectedCard.rank}${selectedCard.symbol}` : 'Select a card'}
                </button>
              </div>
            )}

            {match.phase === 'finished' && (
              <div className={`cb-result cb-result--${match.result?.outcome || 'loss'}`}>
                <h2>{resultTitle}</h2>
                <p>{resultCopy}</p>
                <ul>
                  {match.players.map((player) => (
                    <li key={player.seat}>
                      <span>{player.isYou ? 'You' : player.name}</span>
                      <span>Call {player.bid} · {player.tricks}</span>
                      <strong>{player.score}</strong>
                    </li>
                  ))}
                </ul>
                <button type="button" className="cb-start" disabled={busy} onClick={start}>
                  {busy ? 'Dealing…' : 'Play again'}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </SubPageShell>
  );
}
