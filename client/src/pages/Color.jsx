import { Component, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import SubPageShell from '../components/SubPageShell';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../utils/api';
import { soundEngine } from '../audio/soundEngine';
import GameSoundToggle from '../components/GameSoundToggle';

const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function colorsOf(n) {
  const value = Number(n);
  if (value === 0) return ['red', 'violet'];
  if (value === 5) return ['green', 'violet'];
  return value % 2 === 1 ? ['green'] : ['red'];
}

function sizeOf(n) {
  return n >= 5 ? 'Big' : 'Small';
}

function pickHits(pick, number) {
  if (!pick) return false;
  const colors = colorsOf(number);
  if (pick.type === 'color') return colors.includes(pick.value);
  if (pick.type === 'number') return Number(pick.value) === Number(number);
  return pick.value === sizeOf(number);
}

function pickLabel(pick) {
  if (!pick) return '';
  if (pick.type === 'number') return `Number ${pick.value}`;
  const value = String(pick.value);
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function PeriodCode({ period }) {
  const text = period == null ? '' : String(period);
  if (text.length < 17) return <span className="cg-period">{text || '—'}</span>;
  return (
    <span className="cg-period cg-period-code">
      <span>{text.slice(0, 8)}</span>
      <b>{text.slice(8, 13)}</b>
      <span>{text.slice(13)}</span>
    </span>
  );
}

function safeColors(number, colors) {
  if (Array.isArray(colors) && colors.length) return colors;
  return colorsOf(Number(number));
}

class ColorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <SubPageShell d1 title="Color" className="page-color">
          <div className="cg-shell">
            <p className="cg-error">Color hit a problem. {this.state.error.message}</p>
            <button type="button" className="cg-rules-btn" onClick={() => this.setState({ error: null })}>
              Try again
            </button>
          </div>
        </SubPageShell>
      );
    }
    return this.props.children;
  }
}

function Ball({ number, size = 'md' }) {
  const colors = colorsOf(number);
  const split = colors.length > 1;
  return (
    <span
      className={`cg-ball cg-ball--${size} cg-ball--${colors[0]}${split ? ` cg-ball--split-${colors[1]}` : ''}`}
      aria-hidden
    >
      {number}
    </span>
  );
}

function ColorScreen() {
  const { refreshUser } = useAuth();
  const { socket } = useSocket();
  const [game, setGame] = useState(null);
  const [seconds, setSeconds] = useState(60);
  const [pick, setPick] = useState(null);
  const [mult, setMult] = useState(1);
  const [tab, setTab] = useState('history');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pickRef = useRef(null);
  const roundRef = useRef(null);
  pickRef.current = pick;

  const applyState = useCallback((data, { keepMult = true } = {}) => {
    setGame(data);
    if (data.round?.secondsLeft != null) setSeconds(data.round.secondsLeft);
    roundRef.current = data.round;
    setPick(data.myBet && data.myBet.won == null ? data.myBet : null);
    if (!keepMult && data.myBet?.amount && data.baseStake) {
      setMult(data.myBet.amount / data.baseStake);
    }
  }, []);

  const load = useCallback(async () => {
    const data = await api('/color/state');
    applyState(data);
    return data;
  }, [applyState]);

  useEffect(() => {
    load().catch((err) => setError(err.message || 'Could not load Color'));
  }, [load]);

  useEffect(() => {
    if (!result) return undefined;
    const hide = setTimeout(() => setResult(null), 2600);
    return () => clearTimeout(hide);
  }, [result]);

  useEffect(() => {
    if (!socket) return undefined;
    const onTick = (tick) => {
      if (!tick || tick.secondsLeft == null) return;
      setSeconds((prev) => (prev === tick.secondsLeft ? prev : tick.secondsLeft));
      if (tick.roundId == null) return;
      roundRef.current = { ...(roundRef.current || {}), ...tick };
      setGame((prev) => {
        if (!prev?.round) return prev;
        if (
          prev.round.roundId === tick.roundId
          && prev.round.secondsLeft === tick.secondsLeft
          && prev.round.betsOpen === tick.betsOpen
        ) return prev;
        return { ...prev, round: { ...prev.round, ...tick } };
      });
    };
    const onResult = async (res) => {
      if (!res || res.number == null) return;
      const mine = pickRef.current;
      const won = pickHits(mine, res.number);
      const shown = {
        ...res,
        colors: safeColors(res.number, res.colors),
        size: res.size || sizeOf(res.number),
        pick: mine,
        won,
      };
      setResult(shown);
      setPick(null);
      soundEngine.play(mine ? (won ? 'win' : 'lose') : 'coinLand');
      try {
        const data = await load();
        const settled = data.lastBet?.roundId === res.roundId ? data.lastBet : null;
        setResult({
          ...shown,
          pick: settled || mine,
          won: settled ? Boolean(settled.won) : won,
          payout: settled?.payout || 0,
        });
        refreshUser()?.catch(() => {});
      } catch {
        refreshUser()?.catch(() => {});
      }
    };
    socket.on('color:tick', onTick);
    socket.on('color:result', onResult);
    socket.emit('color:sync');
    return () => {
      socket.off('color:tick', onTick);
      socket.off('color:result', onResult);
    };
  }, [socket, load, refreshUser]);

  const round = game?.round;
  const locked = round ? !round.betsOpen : seconds <= 5;
  const base = game?.baseStake ?? 10;
  const multipliers = game?.multipliers ?? [1, 5, 10, 20, 50, 100];
  const history = game?.history ?? [];
  const stake = pick?.amount || base * mult;
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  const digits = `${mm}${ss}`.split('');

  async function choose(next) {
    if (locked || busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await api('/color/bet', {
        method: 'POST',
        body: JSON.stringify({
          type: next.type,
          value: next.value,
          amount: base * mult,
          roundId: roundRef.current?.roundId,
        }),
      });
      setPick(data.myBet);
      soundEngine.unlock();
      soundEngine.play('uiTap');
      setGame((prev) => (prev ? { ...prev, playableBalance: data.playableBalance, myBet: data.myBet } : prev));
      refreshUser()?.catch(() => {});
    } catch (err) {
      setError(err.message || 'Could not place bet');
    } finally {
      setBusy(false);
    }
  }

  const shownColors = result ? safeColors(result.number, result.colors) : [];
  const timerPct = Math.max(0, Math.min(100, (seconds / 60) * 100));

  return (
    <SubPageShell d1 title="Color" className="page-color" end={<GameSoundToggle />}>
      <div className="cg-shell" onPointerDown={() => soundEngine.unlock()}>
        <section className={`cg-hero${locked ? ' is-urgent' : ''}`}>
          <div className="cg-hero-bar">
            <span className="cg-kicker">1 min · {game?.gameCode || '10001'}</span>
            <button type="button" className="cg-rules-btn" onClick={() => setRulesOpen((open) => !open)}>
              {rulesOpen ? 'Hide rules' : 'Rules'}
            </button>
          </div>
          <span className="cg-timer-label">Time remaining</span>
          <div className={`cg-digits${locked ? ' is-urgent' : ''}`} aria-label={`${mm}:${ss}`}>
            <span>{digits[0]}</span>
            <span>{digits[1]}</span>
            <b>:</b>
            <span>{digits[2]}</span>
            <span>{digits[3]}</span>
          </div>
          <div className="cg-track" aria-hidden>
            <i style={{ width: `${timerPct}%` }} />
          </div>
          <PeriodCode period={round?.period} />
          <div className="cg-recent-balls" aria-label="Recent results">
            {history.slice(0, 5).map((row) => (
              <Ball key={row.roundId} number={row.number} size="sm" />
            ))}
          </div>
        </section>

        {rulesOpen && (
          <section className="cg-rules">
            <div><b>Green</b><span>1, 3, 7, 9 pay 2×. 5 pays 1.5×.</span></div>
            <div><b>Red</b><span>2, 4, 6, 8 pay 2×. 0 pays 1.5×.</span></div>
            <div><b>Violet</b><span>0 and 5 pay 4.5×.</span></div>
            <div><b>Number</b><span>Exact ball pays 9×.</span></div>
            <div><b>Big / Small</b><span>5–9 is Big, 0–4 is Small. Both pay 2×.</span></div>
            <p>A 2% fee comes off the stake first. The period is the date, game code 10001, then today’s round.</p>
          </section>
        )}

        <div className="cg-colors">
          {[
            ['green', 'Green', '2×'],
            ['violet', 'Violet', '4.5×'],
            ['red', 'Red', '2×'],
          ].map(([value, label, pay]) => (
            <button
              key={value}
              type="button"
              className={`cg-color cg-color--${value}${pick?.type === 'color' && pick.value === value ? ' is-on' : ''}`}
              disabled={locked || busy}
              onClick={() => choose({ type: 'color', value })}
            >
              <span>{label}</span>
              <small>{pay}</small>
            </button>
          ))}
        </div>

        <AnimatePresence>
          {result && (
            <motion.div
              className={`cg-result${result.won ? ' is-win' : ''}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <Ball number={result.number} size="sm" />
              <div>
                <strong>{result.number} · {shownColors.join(' + ')} · {result.size || sizeOf(result.number)}</strong>
                <span>
                  {result.pick
                    ? (result.won ? `Won ₹${result.payout || 0}` : 'Pick missed')
                    : 'Round closed'}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="cg-board">
          <span className="cg-board-label">Number · 9×</span>
          <div className="cg-numbers">
            {NUMBERS.map((n) => (
              <button
                key={n}
                type="button"
                className={`cg-num${pick?.type === 'number' && Number(pick.value) === n ? ' is-on' : ''}`}
                disabled={locked || busy}
                onClick={() => choose({ type: 'number', value: n })}
                aria-label={`Number ${n}`}
              >
                <Ball number={n} />
              </button>
            ))}
          </div>
        </div>

        <div className="cg-stakes">
          <button
            type="button"
            className="cg-random"
            disabled={locked || busy}
            onClick={() => choose({ type: 'number', value: Math.floor(Math.random() * 10) })}
          >
            Random
          </button>
          {multipliers.map((value) => (
            <button
              key={value}
              type="button"
              className={`cg-mult${mult === value ? ' is-on' : ''}`}
              onClick={() => setMult(value)}
            >
              X{value}
            </button>
          ))}
        </div>

        <div className="cg-sizes">
          <button
            type="button"
            className={`cg-size cg-size--big${pick?.type === 'size' && pick.value === 'Big' ? ' is-on' : ''}`}
            disabled={locked || busy}
            onClick={() => choose({ type: 'size', value: 'Big' })}
          >
            <span>Big</span>
            <small>5–9 · 2×</small>
          </button>
          <button
            type="button"
            className={`cg-size cg-size--small${pick?.type === 'size' && pick.value === 'Small' ? ' is-on' : ''}`}
            disabled={locked || busy}
            onClick={() => choose({ type: 'size', value: 'Small' })}
          >
            <span>Small</span>
            <small>0–4 · 2×</small>
          </button>
        </div>

        <div className={`cg-stake-bar${locked ? ' is-locked' : ''}${pick ? ' is-on' : ''}`}>
          <span>
            {pick
              ? `${pickLabel(pick)} locked${locked ? ' · closed' : ''}`
              : locked
                ? 'Bets closed'
                : 'Choose a color, number, or size'}
          </span>
          <strong>₹{stake}</strong>
        </div>
        {error && <p className="cg-error">{error}</p>}

        <div className="cg-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'is-on' : ''} onClick={() => setTab('history')}>
            Game history
          </button>
          <button type="button" role="tab" aria-selected={tab === 'chart'} className={tab === 'chart' ? 'is-on' : ''} onClick={() => setTab('chart')}>
            Chart
          </button>
        </div>

        {tab === 'history' ? (
          <div className="cg-table-wrap">
            <table className="cg-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Number</th>
                  <th>Big Small</th>
                  <th>Color</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => {
                  const colors = safeColors(row.number, row.colors);
                  return (
                  <tr key={row.roundId}>
                    <td><PeriodCode period={row.period} /></td>
                    <td className={`cg-num-cell cg-num-cell--${colors[0]}`}>{row.number}</td>
                    <td>{row.size || sizeOf(row.number)}</td>
                    <td>
                      <span className="cg-dots">
                        {colors.map((color) => (
                          <i key={color} className={`cg-dot cg-dot--${color}`} />
                        ))}
                      </span>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="cg-chart">
            <div className="cg-chart-row">
              {history.slice(0, 10).map((row) => (
                <Ball key={row.roundId} number={row.number} size="sm" />
              ))}
            </div>
            <div className="cg-chart-stats">
              {['green', 'violet', 'red'].map((color) => (
                <span key={color} className={`cg-stat cg-stat--${color}`}>
                  {color} {history.filter((row) => safeColors(row.number, row.colors).includes(color)).length}
                </span>
              ))}
              <span className="cg-stat">Big {history.filter((row) => row.size === 'Big').length}</span>
              <span className="cg-stat">Small {history.filter((row) => row.size === 'Small').length}</span>
            </div>
          </div>
        )}
      </div>
    </SubPageShell>
  );
}

export default function Color() {
  return (
    <ColorBoundary>
      <ColorScreen />
    </ColorBoundary>
  );
}
