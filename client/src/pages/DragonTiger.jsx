import { useCallback, useEffect, useRef, useState } from 'react';
import SubPageShell from '../components/SubPageShell';
import GameSoundToggle from '../components/GameSoundToggle';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../utils/api';
import { soundEngine } from '../audio/soundEngine';

const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
const REDS = new Set(['H', 'D']);

function rankLabel(rank) {
  return rank === 'T' ? '10' : rank;
}

function money(n) {
  return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function CardFace({ card }) {
  if (!card) return null;
  const red = REDS.has(card.suit);
  const label = rankLabel(card.rank);
  return (
    <div className={`dt-face${red ? ' is-red' : ''}`}>
      <b>{label}<small>{SUIT[card.suit]}</small></b>
      <strong>{SUIT[card.suit]}</strong>
      <b className="dt-corner">{label}<small>{SUIT[card.suit]}</small></b>
    </div>
  );
}

function PlayingCard({ card, shown }) {
  return (
    <div className={`dt-card${shown && card ? ' is-up' : ''}`}>
      <div className="dt-card-inner">
        <div className="dt-back" aria-hidden><span /></div>
        <CardFace card={card} />
      </div>
    </div>
  );
}

export default function DragonTiger() {
  const { refreshUser } = useAuth();
  const { socket } = useSocket();
  const [config, setConfig] = useState(null);
  const [round, setRound] = useState(null);
  const [seconds, setSeconds] = useState(15);
  const [deal, setDeal] = useState(null);
  const [choice, setChoice] = useState(null);
  const [amount, setAmount] = useState(10);
  const [mine, setMine] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sounded = useRef(null);

  const betsOpen = round?.betsOpen !== false && seconds > (round?.betCloseSeconds ?? 4);
  const options = config?.betOptions ?? [10, 25, 50, 100, 250, 500];
  const recent = config?.recent ?? [];

  const load = useCallback(async () => {
    const [cfg, hist] = await Promise.all([
      api('/dragon-tiger/config'),
      api('/dragon-tiger/history').catch(() => []),
    ]);
    setConfig(cfg);
    setHistory(hist);
    setRound(cfg.round);
    if (cfg.round?.secondsLeft != null) setSeconds(cfg.round.secondsLeft);
    if (cfg.mine) setMine(cfg.mine);
    if (cfg.betOptions?.length) {
      setAmount((prev) => (cfg.betOptions.includes(prev) ? prev : cfg.betOptions[0]));
    }
  }, []);

  useEffect(() => {
    load().catch((err) => setError(err.message || 'Could not load game'));
  }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    const onTick = (state) => setRound(state);
    socket.on('dt:tick', onTick);
    socket.emit('dt:sync');
    return () => socket.off('dt:tick', onTick);
  }, [socket]);

  useEffect(() => {
    if (!round?.roundEndsAt) return undefined;
    const tick = () => setSeconds(Math.max(0, Math.floor((round.roundEndsAt - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [round?.roundEndsAt]);

  useEffect(() => {
    if (!round?.roundId || round.betsOpen) {
      setDeal(null);
      return undefined;
    }
    let cancel = false;
    let timer = 0;
    const roundId = round.roundId;
    const pull = () => {
      api(`/dragon-tiger/reveal?roundId=${roundId}`)
        .then((data) => {
          if (cancel) return;
          if (!data?.dragon) {
            timer = window.setTimeout(pull, 400);
            return;
          }
          setDeal(data);
          if (sounded.current !== data.roundId) {
            sounded.current = data.roundId;
            soundEngine.play('cardPlace');
            if (mine && Number(mine.roundId) === Number(data.roundId)) {
              soundEngine.play(mine.won ? 'win' : 'lose');
            }
          }
        })
        .catch(() => {
          if (!cancel) timer = window.setTimeout(pull, 800);
        });
    };
    pull();
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [round?.roundId, round?.betsOpen, mine]);

  useEffect(() => {
    if (betsOpen) setMine((prev) => (prev && round && Number(prev.roundId) !== Number(round.roundId) ? null : prev));
  }, [betsOpen, round]);

  useEffect(() => {
    if (!deal?.winner) return;
    setConfig((prev) => {
      if (!prev) return prev;
      const next = [{ roundId: deal.roundId, winner: deal.winner }, ...(prev.recent || [])]
        .filter((row, index, list) => list.findIndex((item) => item.roundId === row.roundId) === index)
        .slice(0, 14);
      return { ...prev, recent: next };
    });
  }, [deal]);

  const place = async (side) => {
    const pick = side || choice;
    if (!pick || !betsOpen || busy || locked) return;
    setChoice(pick);
    setBusy(true);
    setError('');
    try {
      const data = await api('/dragon-tiger/play', {
        method: 'POST',
        body: JSON.stringify({ choice: pick, betAmount: amount, roundId: round?.roundId }),
      });
      setMine(data);
      if (data.balance != null) {
        setConfig((prev) => (prev ? { ...prev, playableBalance: data.balance + (data.bonusBalance || 0), balance: data.balance } : prev));
      }
      refreshUser()?.catch(() => {});
      const hist = await api('/dragon-tiger/history').catch(() => null);
      if (hist) setHistory(hist);
      soundEngine.play('cardTap');
    } catch (err) {
      setChoice(null);
      setError(err.message || 'Could not place bet');
    } finally {
      setBusy(false);
    }
  };

  const shown = Boolean(deal?.dragon);
  const winner = shown ? deal.winner : null;
  const locked = Boolean(mine && round && Number(mine.roundId) === Number(round.roundId));
  const myChoice = locked ? mine.choice : choice;
  const stake = locked ? mine.betAmount : amount;
  const beads = (deal && !betsOpen ? [{ roundId: deal.roundId, winner: deal.winner }, ...recent] : recent)
    .filter((row, index, list) => list.findIndex((item) => item.roundId === row.roundId) === index)
    .slice(0, 18)
    .reverse();
  const banner = winner
    ? (winner === 'tie' ? 'Tie' : winner[0].toUpperCase() + winner.slice(1))
    : (betsOpen ? 'Place Your Bet' : 'Revealing');

  return (
    <SubPageShell d1 title="Dragon Tiger" className="page-dt" end={<GameSoundToggle />}>
      <section className="dt-board">
        <div className="dt-sky">
          <img className="dt-mascot is-dragon" src="/dt-dragon.png" alt="" />
          <div className="dt-duel">
            <PlayingCard card={shown ? deal.dragon : null} shown={shown} />
            <em>{winner === 'tie' ? 'TIE' : 'VS'}</em>
            <PlayingCard card={shown ? deal.tiger : null} shown={shown} />
          </div>
          <img className="dt-mascot is-tiger" src="/dt-tiger.png" alt="" />
          <div className={`dt-pill${betsOpen ? '' : ' is-closed'}`}>
            {betsOpen ? 'Free Time ' : ''}<b>{seconds}</b>
          </div>
        </div>

        <div className="dt-track" aria-label="Recent results">
          {beads.map((row, index) => (
            <i
              key={row.roundId}
              className={`is-${row.winner}${index === beads.length - 1 ? ' is-live' : ''}`}
              title={row.winner}
            >
              {row.winner === 'dragon' ? 'D' : row.winner === 'tiger' ? 'T' : 'Tie'}
            </i>
          ))}
        </div>

        <div className="dt-arena">
          <p className={`dt-banner${winner ? ` is-${winner}` : ''}`}>{banner}</p>
          {[
            ['dragon', 'Dragon', '1:1', '/dt-dragon.png'],
            ['tie', 'Tie', '8:1', ''],
            ['tiger', 'Tiger', '1:1', '/dt-tiger.png'],
          ].map(([id, label, odds, art]) => (
            <button
              key={id}
              type="button"
              className={`dt-spot is-${id}${myChoice === id ? ' is-on' : ''}${winner === id ? ' is-win' : ''}`}
              disabled={!betsOpen || locked || busy}
              onClick={() => place(id)}
            >
              {art && <img className="dt-ghost" src={art} alt="" />}
              {id === 'tie' ? <strong>{odds}</strong> : <b>{label}</b>}
              <small>{id === 'tie' ? label : odds}</small>
              {myChoice === id && <i className={`dt-mini c${stake}`}>{stake}</i>}
            </button>
          ))}
        </div>

        <div className="dt-tray">
          {options.map((value) => (
            <button
              key={value}
              type="button"
              className={`dt-chip c${value}${amount === value ? ' is-on' : ''}`}
              disabled={!betsOpen || locked}
              onClick={() => setAmount(value)}
            >
              {value}
            </button>
          ))}
        </div>

        <div className="dt-foot">
          <b>₹{money(config?.playableBalance)}</b>
          <span>5% commission</span>
        </div>
        {shown && mine && Number(mine.roundId) === Number(deal.roundId) && (
          <p className={`dt-result${mine.won ? ' is-win' : ''}`}>
            {mine.won ? `Won ₹${money(mine.payout)}` : `Lost ₹${money(mine.betAmount)}`}
          </p>
        )}
        {error && <p className="dt-error">{error}</p>}
      </section>

      <section className="dt-history">
        <h2>My bets</h2>
        {history.length === 0 && <p>No bets yet</p>}
        {history.map((row) => (
          <div key={`${row.roundId}-${row.choice}`} className="dt-row">
            <span className={`is-${row.choice}`}>{row.choice}</span>
            <span>₹{money(row.betAmount)}</span>
            <b className={row.won ? 'is-win' : ''}>{row.won ? `+₹${money(row.payout)}` : 'Lost'}</b>
          </div>
        ))}
      </section>
    </SubPageShell>
  );
}
