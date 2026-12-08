import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../utils/api';
import { soundEngine } from '../audio/soundEngine';
import { getAvatarSrc } from '../data/kungFuPandaAvatars';

const GROWTH = 0.00006;

function multiplierAt(elapsedMs) {
  if (elapsedMs <= 0) return 1;
  return Math.max(1, Math.floor(Math.exp(GROWTH * elapsedMs) * 100) / 100);
}

function money(n) {
  return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function chipClass(value) {
  if (value >= 10) return 'is-high';
  if (value >= 2) return 'is-mid';
  return 'is-low';
}

const PHASE_RANK = { betting: 0, flying: 1, crashed: 2 };

function flightCurve(multiplier) {
  const top = Math.max(Number(multiplier) || 1, 1);
  if (top < 1.08) {
    const line = 'M42 168 L116 152';
    return { line, fill: `${line} L116 200 L42 200 Z`, last: [116, 152], angle: -12 };
  }
  const yMax = Math.max(top * 1.15, 2.4);
  const xMax = Math.max(top * 1.15, 3.2);
  const steps = 80;
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const m = 1 + (top - 1) * (i / steps);
    const xT = Math.log(Math.max(m, 1.0001)) / Math.log(xMax);
    const yT = (m - 1) / Math.max(0.05, yMax - 1);
    const xEase = Math.pow(Math.min(1, Math.max(0, xT)), 0.52);
    const yEase = Math.pow(Math.min(1, Math.max(0, yT)), 0.62);
    pts.push([18 + xEase * 250, 180 - yEase * 128]);
  }
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ');
  const last = pts[pts.length - 1];
  const prev = pts[Math.max(0, pts.length - 8)];
  const angle = ((Math.atan2(last[1] - prev[1], last[0] - prev[0]) * 180) / Math.PI) * 0.72;
  return {
    line,
    fill: `${line} L${last[0].toFixed(2)} 200 L0 200 Z`,
    last,
    angle: Number.isFinite(angle) ? angle : -18,
  };
}

function FlightGraph({ roundRef, offsetRef, raysRef }) {
  const fillRef = useRef(null);
  const lineRef = useRef(null);
  const planeRef = useRef(null);
  const propRef = useRef(null);

  useEffect(() => {
    let frame = 0;
    let spin = 0;
    let last = performance.now();
    const draw = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const current = roundRef.current;
      let multiplier = 1;
      let crashed = false;
      let flying = false;
      if (current?.phase === 'flying' && current.flightStartedAt) {
        flying = true;
        const elapsed = Date.now() + offsetRef.current - current.flightStartedAt;
        multiplier = Math.max(1, Math.exp(GROWTH * Math.max(0, elapsed)));
      } else if (current?.phase === 'crashed') {
        crashed = true;
        multiplier = Number(current.crashPoint || current.multiplier || 1);
      }
      if (flying) {
        const rate = Math.min(280, 32 + (multiplier - 1) * 26);
        spin = (spin + rate * dt) % 360;
      }
      const rays = raysRef.current;
      if (rays) rays.style.transform = `translate(-50%, -50%) rotate(${spin.toFixed(2)}deg)`;
      const curve = flightCurve(multiplier);
      const graphOn = crashed ? 'hidden' : 'visible';
      lineRef.current?.setAttribute('d', curve.line);
      fillRef.current?.setAttribute('d', curve.fill);
      lineRef.current?.setAttribute('visibility', graphOn);
      fillRef.current?.setAttribute('visibility', graphOn);
      const plane = planeRef.current;
      if (plane) {
        const scale = multiplier > 20 ? 0.95 : 1.08;
        const x = Math.min(318, Math.max(34, curve.last[0]));
        const y = Math.min(172, curve.last[1]);
        plane.setAttribute('visibility', graphOn);
        plane.setAttribute(
          'transform',
          `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${curve.angle.toFixed(2)}) scale(${scale})`,
        );
      }
      if (flying && propRef.current) {
        propRef.current.setAttribute('transform', `rotate(${(now * 1.4) % 360} 26 -7)`);
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [roundRef, offsetRef, raysRef]);

  return (
    <>
      <svg className="av-svg" viewBox="0 0 360 200" aria-hidden>
        <path ref={fillRef} className="av-fill" />
        <path ref={lineRef} className="av-line" />
      </svg>
      <svg className="av-svg av-svg-plane" viewBox="0 0 360 200" aria-hidden>
        <g ref={planeRef} className="av-plane">
          <image
            href="/aviator-plane.png?v=4"
            x="-98"
            y="-56"
            width="136"
            height="78"
          />
        </g>
      </svg>
    </>
  );
}

function Avatar({ user, className = '' }) {
  return <img className={className} src={getAvatarSrc({ avatar_url: user?.avatarUrl })} alt="" />;
}

export default function Aviator() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { socket, connected } = useSocket();
  const [game, setGame] = useState(null);
  const [live, setLive] = useState(1);
  const [tab, setTab] = useState('bets');
  const [modes, setModes] = useState(['bet', 'bet']);
  const [panels, setPanels] = useState([
    { amount: 10, autoBet: false, autoOn: false, autoAt: 2 },
    { amount: 10, autoBet: false, autoOn: false, autoAt: 2 },
  ]);
  const [queued, setQueued] = useState([false, false]);
  const [busy, setBusy] = useState([false, false]);
  const [error, setError] = useState('');
  const panelsRef = useRef(panels);
  const roundRef = useRef(null);
  const offsetRef = useRef(0);
  const armedRef = useRef([null, null]);
  const histRef = useRef(null);
  const raysRef = useRef(null);
  panelsRef.current = panels;

  const apply = useCallback((data) => {
    if (!data) return;
    const nextId = Number(data.round?.roundId || 0);
    const current = roundRef.current;
    const currentId = Number(current?.roundId || 0);
    if (currentId && nextId && nextId < currentId) return;
    let round = data.round;
    if (round && current && nextId === currentId) {
      const currentRank = PHASE_RANK[current.phase] ?? 0;
      const nextRank = PHASE_RANK[round.phase] ?? 0;
      if (currentRank > nextRank) {
        round = {
          ...round,
          phase: current.phase,
          flightStartedAt: current.flightStartedAt,
          crashPoint: current.crashPoint,
          multiplier: current.multiplier,
          bettingEndsAt: current.bettingEndsAt,
        };
      }
    }
    const next = round ? { ...data, round } : data;
    if (next.round) roundRef.current = next.round;
    if (next.round?.serverTime) offsetRef.current = next.round.serverTime - Date.now();
    setGame(next);
  }, []);

  const load = useCallback(async () => {
    const data = await api('/aviator/state');
    apply(data);
    return data;
  }, [apply]);

  useEffect(() => {
    load().catch((err) => setError(err.message || 'Could not load Aviator'));
  }, [load]);

  useEffect(() => {
    if (connected) return undefined;
    const poll = setInterval(() => load().catch(() => {}), 1000);
    return () => clearInterval(poll);
  }, [connected, load]);

  useEffect(() => {
    if (!socket) return undefined;
    const onTick = (tick) => {
      if (!tick) return;
      const nextId = Number(tick.roundId || 0);
      const currentId = Number(roundRef.current?.roundId || 0);
      if (currentId && nextId && nextId < currentId) return;
      if (tick.serverTime) offsetRef.current = tick.serverTime - Date.now();
      const sameRound = !currentId || nextId === currentId;
      roundRef.current = sameRound ? { ...(roundRef.current || {}), ...tick } : { ...tick };
      setGame((prev) => {
        if (!prev) return prev;
        if (sameRound) return { ...prev, round: { ...prev.round, ...tick } };
        return {
          ...prev,
          round: { ...tick },
          myBets: [],
          roundBets: [],
          betCount: 0,
          cashedCount: 0,
          bettorCount: 0,
          totalWin: 0,
        };
      });
    };
    const onCrash = (payload) => {
      if (!payload) return;
      roundRef.current = payload;
      setLive(payload.crashPoint || payload.multiplier || 1);
      setGame((prev) => (prev ? {
        ...prev,
        round: payload,
        history: payload.history || prev.history,
      } : prev));
      load().catch(() => {});
    };
    const onBets = () => load().catch(() => {});
    socket.on('aviator:tick', onTick);
    socket.on('aviator:crash', onCrash);
    socket.on('aviator:bets', onBets);
    socket.emit('aviator:sync');
    return () => {
      socket.off('aviator:tick', onTick);
      socket.off('aviator:crash', onCrash);
      socket.off('aviator:bets', onBets);
    };
  }, [socket, load]);

  useEffect(() => {
    let frame = 0;
    const loop = () => {
      const current = roundRef.current;
      if (current?.phase === 'flying' && current.flightStartedAt) {
        const elapsed = Date.now() + offsetRef.current - current.flightStartedAt;
        const next = multiplierAt(elapsed);
        soundEngine.setAviatorFlight(next);
        setLive((prev) => (prev === next ? prev : next));
      } else if (current?.phase === 'crashed') {
        const crashedAt = current.crashPoint || current.multiplier || 1;
        setLive((prev) => (prev === crashedAt ? prev : crashedAt));
      } else {
        setLive((prev) => (prev === 1 ? prev : 1));
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      soundEngine.stopAviatorFlight();
    };
  }, []);

  const round = game?.round;
  const phase = round?.phase || 'betting';
  const heardPhase = useRef(null);

  useEffect(() => {
    const prev = heardPhase.current;
    if (prev === phase) return;
    heardPhase.current = phase;
    if (!prev) {
      if (phase === 'flying') soundEngine.startAviatorFlight();
      return;
    }
    if (phase === 'flying') soundEngine.startAviatorFlight();
    else soundEngine.stopAviatorFlight();
    if (phase === 'crashed' && prev === 'flying') soundEngine.play('aviatorCrash');
    if (phase === 'betting' && prev === 'crashed') soundEngine.play('aviatorOpen');
  }, [phase]);
  const crashed = phase === 'crashed';
  const shown = crashed ? (round?.crashPoint || live) : live;
  const history = [...(game?.history || [])].reverse();
  const addChips = [100, 200, 500, 1000];
  const minStake = game?.minStake ?? 10;
  const maxStake = game?.maxStake ?? 10000;

  useEffect(() => {
    const el = histRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [history.length, phase]);

  const submit = useCallback(async (slot) => {
    const panel = panelsRef.current[slot];
    setBusy((prev) => prev.map((flag, index) => (index === slot ? true : flag)));
    setError('');
    try {
      const data = await api('/aviator/bet', {
        method: 'POST',
        body: JSON.stringify({
          slot,
          amount: panel.amount,
          autoCashout: panel.autoOn ? Number(panel.autoAt) : null,
        }),
      });
      apply(data);
      setQueued((prev) => prev.map((flag, index) => (index === slot ? false : flag)));
      soundEngine.play('aviatorBet');
      refreshUser()?.catch(() => {});
    } catch (err) {
      armedRef.current[slot] = null;
      const message = err.message || 'Could not place bet';
      if (/closed/i.test(message)) {
        setQueued((prev) => prev.map((flag, index) => (index === slot ? true : flag)));
        setError('');
      } else if (/already placed/i.test(message)) {
        load().catch(() => {});
      } else {
        setError(message);
      }
    } finally {
      setBusy((prev) => prev.map((flag, index) => (index === slot ? false : flag)));
    }
  }, [apply, refreshUser, load]);

  useEffect(() => {
    if (phase !== 'betting' || !round?.roundId) return;
    [0, 1].forEach((slot) => {
      const panel = panelsRef.current[slot];
      const mine = (game?.myBets || []).some((bet) => bet.slot === slot && Number(bet.roundId) === Number(round.roundId));
      if (mine || armedRef.current[slot] === round.roundId) return;
      if (panel.autoBet || queued[slot]) {
        armedRef.current[slot] = round.roundId;
        submit(slot);
      }
    });
  }, [phase, round?.roundId, queued, game?.myBets, submit]);

  function setAmount(slot, amount) {
    const playable = Number(game?.playableBalance);
    const cap = Math.min(maxStake, Number.isFinite(playable) && playable >= minStake ? playable : maxStake);
    const value = Math.min(cap, Math.max(minStake, Math.round(amount)));
    setPanels((prev) => prev.map((panel, index) => (index === slot ? { ...panel, amount: value } : panel)));
  }

  function betOnThisRound(slot) {
    const roundId = Number(round?.roundId || 0);
    return (game?.myBets || []).find((bet) => bet.slot === slot && Number(bet.roundId) === roundId);
  }

  async function onAction(slot) {
    const mine = betOnThisRound(slot);
    if (mine && mine.won == null && phase === 'betting') {
      setBusy((prev) => prev.map((flag, index) => (index === slot ? true : flag)));
      try {
        apply(await api('/aviator/cancel', { method: 'POST', body: JSON.stringify({ slot }) }));
        soundEngine.play('uiTap', { volume: 0.6 });
        refreshUser()?.catch(() => {});
      } catch (err) {
        setError(err.message || 'Could not cancel');
      } finally {
        setBusy((prev) => prev.map((flag, index) => (index === slot ? false : flag)));
      }
      return;
    }
    if (mine && mine.won == null && phase === 'flying') {
      setBusy((prev) => prev.map((flag, index) => (index === slot ? true : flag)));
      try {
        apply(await api('/aviator/cashout', { method: 'POST', body: JSON.stringify({ slot }) }));
        soundEngine.play('aviatorCash');
        refreshUser()?.catch(() => {});
      } catch (err) {
        setError(err.message || 'Could not cash out');
        load().catch(() => {});
      } finally {
        setBusy((prev) => prev.map((flag, index) => (index === slot ? false : flag)));
      }
      return;
    }
    if (queued[slot]) {
      setQueued((prev) => prev.map((flag, index) => (index === slot ? false : flag)));
      return;
    }
    if (phase === 'betting') {
      submit(slot);
      return;
    }
    setQueued((prev) => prev.map((flag, index) => (index === slot ? true : flag)));
  }

  const faces = (game?.roundBets || []).slice(0, 3);
  const meter = game?.betCount ? Math.min(100, (game.cashedCount / game.betCount) * 100) : 0;
  const rows = tab === 'previous' ? game?.previousBets || [] : tab === 'top' ? game?.top || [] : game?.roundBets || [];

  return (
    <div className="av-page" onPointerDown={() => soundEngine.unlock()}>
      <header className="av-head">
        <span className="av-logo">Aviator</span>
        <button type="button" className="av-balance" onClick={() => navigate('/wallet')}>
          {money(game?.balance)} <small>INR</small>
        </button>
        <button type="button" className="av-menu" onClick={() => navigate('/home')} aria-label="Menu">
          <i /><i /><i />
        </button>
      </header>

      <div className="av-history" ref={histRef} aria-label="Recent multipliers">
        {history.map((value, index) => (
          <span key={`${value}-${index}`} className={`av-chip ${chipClass(value)}`}>{Number(value).toFixed(2)}x</span>
        ))}
        <button
          type="button"
          className="av-more"
          aria-label="Older multipliers"
          onClick={() => {
            const el = histRef.current;
            if (!el) return;
            el.scrollLeft = el.scrollLeft > 8 ? 0 : el.scrollWidth;
          }}
        >
          ···
        </button>
      </div>

      <section className="av-stage">
        <div className="av-sky" aria-hidden>
          <div className="av-rays" ref={raysRef} />
        </div>
        <FlightGraph roundRef={roundRef} offsetRef={offsetRef} raysRef={raysRef} />
        <div className={`av-mult${crashed ? ' is-crash' : ''}`}>
          {crashed && <em>FLEW AWAY!</em>}
          <strong>{Number(shown || 1).toFixed(2)}x</strong>
        </div>
        <div className="av-players">
          {faces.map((bet) => <Avatar key={bet.id} user={bet} />)}
          <span>{game?.bettorCount || 0}</span>
        </div>
      </section>

      <div className="av-panels">
      {[0, 1].map((slot) => {
        const panel = panels[slot];
        const mine = betOnThisRound(slot);
        const open = mine && mine.won == null;
        const cashed = mine && mine.won === true;
        let kind = 'bet';
        let title = 'Bet';
        let sub = `${money(panel.amount)} INR`;
        if (open && phase === 'betting') {
          kind = 'cancel';
          title = 'Cancel';
          sub = `${money(mine.amount)} INR`;
        } else if (open && phase === 'flying') {
          kind = 'cash';
          title = 'Cash Out';
          sub = `${money(mine.amount * shown)} INR`;
        } else if (cashed) {
          kind = 'done';
          title = 'Cashed';
          sub = `${money(mine.payout)} INR`;
        } else if (queued[slot]) {
          kind = 'cancel';
          title = 'Cancel';
          sub = 'Next round';
        }
        return (
          <section className="av-card" key={slot}>
            <div className="av-switch" role="tablist">
              <button type="button" className={modes[slot] === 'bet' ? 'is-on' : ''} onClick={() => setModes((prev) => prev.map((mode, index) => (index === slot ? 'bet' : mode)))}>Bet</button>
              <button type="button" className={modes[slot] === 'auto' ? 'is-on' : ''} onClick={() => setModes((prev) => prev.map((mode, index) => (index === slot ? 'auto' : mode)))}>Auto</button>
            </div>
            {modes[slot] === 'auto' && (
              <div className="av-autos">
                <label>
                  <input
                    type="checkbox"
                    checked={panel.autoBet}
                    onChange={() => setPanels((prev) => prev.map((item, index) => (index === slot ? { ...item, autoBet: !item.autoBet } : item)))}
                  />
                  Auto bet
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={panel.autoOn}
                    onChange={() => setPanels((prev) => prev.map((item, index) => (index === slot ? { ...item, autoOn: !item.autoOn } : item)))}
                  />
                  Auto cash out
                  <input
                    type="number"
                    min="1.1"
                    max="1000"
                    step="0.1"
                    value={panel.autoAt}
                    onChange={(event) => setPanels((prev) => prev.map((item, index) => (index === slot ? { ...item, autoAt: event.target.value } : item)))}
                  />
                </label>
              </div>
            )}
            <div className="av-bet-body">
              <div className="av-step">
                <button type="button" onClick={() => setAmount(slot, panel.amount - 10)} aria-label="Decrease">−</button>
                <strong>{money(panel.amount)}</strong>
                <button type="button" onClick={() => setAmount(slot, panel.amount + 10)} aria-label="Increase">+</button>
              </div>
              <div className="av-quicks">
                {addChips.map((value) => (
                  <button type="button" key={value} onClick={() => setAmount(slot, panel.amount + value)}>
                    {value.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`av-go is-${kind}`}
                disabled={busy[slot] || kind === 'done'}
                onClick={() => onAction(slot)}
              >
                <b>{title}</b>
                <span>{sub}</span>
              </button>
            </div>
          </section>
        );
      })}

      </div>
      {error && <p className="av-error">{error}</p>}

      <div className="av-tabs" role="tablist">
        {[
          ['bets', 'All Bets'],
          ['previous', 'Previous'],
          ['top', 'Top'],
        ].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      <section className="av-list">
        {tab === 'bets' && (
          <div className="av-summary">
            <div>
              <div className="av-faces">
                {faces.map((bet) => <Avatar key={bet.id} user={bet} />)}
                <span>{game?.cashedCount || 0}/{game?.betCount || 0} Bets</span>
              </div>
              <div className="av-meter"><i style={{ width: `${meter}%` }} /></div>
            </div>
            <div className="av-total">
              <strong>{money(game?.totalWin)}</strong>
              <span>Total win INR</span>
            </div>
          </div>
        )}
        {rows.length === 0 && <p className="av-empty">No bets yet</p>}
        {rows.length > 0 && (
          <div className="av-cols">
            <span>Player</span>
            <span>Bet INR</span>
            <span>X</span>
            <span>Win INR</span>
          </div>
        )}
        {rows.map((bet) => (
          <div className="av-row" key={bet.id}>
            <Avatar user={bet} />
            <span className="av-name">{bet.username}</span>
            <span className="av-amt">{money(bet.amount)}</span>
            <span className={`av-result ${bet.won ? chipClass(bet.cashedAt) : ''}`}>
              {bet.won ? `${Number(bet.cashedAt).toFixed(2)}x` : bet.won === false ? '—' : '…'}
            </span>
            <span className="av-win">{bet.won ? money(bet.payout) : '—'}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
