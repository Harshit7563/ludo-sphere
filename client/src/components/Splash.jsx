import { useEffect, useRef, useState } from 'react';

const LINES = [
  "India's #1 skilled gaming app",
  'Safe, secure & easy payment methods',
  '24x7 customer service support',
  'Fair and responsible play protect',
  'Best Value and Top Rewards',
  'Tournament,Salon Room,Multiplayers,Slot',
];

const BG = 'https://d1.game/jpg/hallBg-DRMveGQa.jpg';

export default function Splash({ ready = true, onFinish }) {
  const finishRef = useRef(onFinish);
  const readyRef = useRef(ready);
  finishRef.current = onFinish;
  readyRef.current = ready;
  const [pct, setPct] = useState(0);
  const [line, setLine] = useState(0);

  useEffect(() => {
    let raf = 0;
    let start = 0;
    let timer = 0;
    let finished = false;
    const step = (now) => {
      if (!start) start = now;
      const t = now - start;
      let value = 0;
      if (t < 1000) {
        const eased = t / 1000;
        value = 70 * (1 - (1 - eased) ** 2);
      } else if (!readyRef.current) {
        value = Math.min(96, 70 + (t - 1000) / 80);
      } else {
        const eased = Math.min(1, (t - 1000) / 700);
        value = 70 + 30 * (1 - (1 - eased) ** 2);
      }
      setPct(value);
      if (value >= 100) {
        if (!finished) {
          finished = true;
          timer = window.setTimeout(() => finishRef.current(), 300);
        }
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const slogan = window.setInterval(() => {
      setLine((index) => (index + 1) % LINES.length);
    }, 5000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearInterval(slogan);
    };
  }, []);

  return (
    <div className="d1-load" style={{ backgroundImage: `url(${BG})` }}>
      <img className="d1-load-service" src="/d1-load-service.png" alt="" />
      <img className="d1-load-logo" src="/a1-load-logo.png" alt="a1.game" />
      <div className="d1-load-pct">{Math.floor(Math.min(100, pct))}%</div>
      <div className="d1-load-track">
        <img src="/d1-load-track.png" alt="" />
        <div className="d1-load-fill" style={{ backgroundSize: `${Math.min(100, pct)}% 100%` }} />
      </div>
      <p className="d1-load-line">{LINES[line]}</p>
    </div>
  );
}
