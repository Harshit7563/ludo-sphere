import { useEffect, useRef, useState } from 'react';
import { DICE_FRAME_COUNT, getDiceFramePath } from '../game/diceAssets';

const SPIN_MS = 880;

export default function DiceRollAnim({ settleFrame = null }) {
  const [frame, setFrame] = useState(1);
  const settleRef = useRef(settleFrame);
  settleRef.current = settleFrame;

  useEffect(() => {
    let raf = 0;
    const start = performance.now();

    const tick = (now) => {
      const elapsed = now - start;
      const target = settleRef.current;
      if (target && elapsed >= SPIN_MS) {
        setFrame(target);
      } else {
        const index = Math.floor((elapsed / SPIN_MS) * DICE_FRAME_COUNT) % DICE_FRAME_COUNT;
        setFrame(index + 1);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <img
      src={getDiceFramePath(frame)}
      alt=""
      className="dice-render dice-render--rolling"
      draggable={false}
    />
  );
}
