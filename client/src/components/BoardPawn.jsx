import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { usePawnHop } from '../hooks/usePawnHop';
import { yardPercent } from '../game/yardLayout';
import { PAWN_IMAGES } from '../game/gameAssets';

const hopMove = {
  type: 'tween',
  duration: 0.34,
  ease: [0.22, 0.72, 0.24, 1],
};

const hopEnter = { y: -14, scale: 0.96 };
const hopLand = { y: 0, scale: 1 };

export default function BoardPawn({
  color,
  tokenIndex,
  serverPosition,
  yardSlot,
  yardLayerEl,
  movable = false,
  onTokenClick,
  stackShift = { dx: 0, dy: 0 },
  stackZ = 1,
}) {
  const { inYard, grid, hopKey, isHopping } = usePawnHop(color, serverPosition);
  const canClick = movable && !isHopping;

  const pawnImg = (
    <img
      src={PAWN_IMAGES[color]}
      alt=""
      className={`ludo-pawn ludo-pawn--${color}`}
      draggable={false}
    />
  );

  const yardPos = yardSlot ? yardPercent(yardSlot) : null;

  const yardNode =
    inYard && yardPos ? (
      <motion.button
        type="button"
        key={`yard-${color}-${tokenIndex}`}
        className={`ludo-pawn-marker in-yard ${canClick ? 'movable' : ''}`}
        style={{
          left: yardPos.left,
          top: yardPos.top,
          zIndex: stackZ,
          '--pawn-dx': `${stackShift.dx}px`,
          '--pawn-dy': `${stackShift.dy}px`,
          '--pawn-anchor': `${yardPos.anchorY ?? 82}%`,
          '--pawn-scale': yardPos.scale ?? 1,
        }}
        onClick={() => canClick && onTokenClick?.(tokenIndex)}
        whileTap={canClick ? { scale: 0.88 } : {}}
        aria-label={`Token ${tokenIndex + 1}`}
      >
        {pawnImg}
      </motion.button>
    ) : null;

  const pathNode =
    !inYard && grid ? (
      <div
        className="path-cell-slot path-cell-slot--pawn"
        style={{ gridRow: grid[0] + 1, gridColumn: grid[1] + 1 }}
      >
        <button
          type="button"
          key={`hop-${color}-${tokenIndex}-${hopKey}`}
          className={`ludo-pawn-marker on-path pawn-hop ${canClick ? 'movable' : ''} ${isHopping ? 'pawn-hop--active' : ''}`}
          style={{
            zIndex: stackZ + (isHopping ? 3 : 0),
            '--pawn-dx': `${stackShift.dx}px`,
            '--pawn-dy': `${stackShift.dy}px`,
            '--pawn-anchor': '82%',
            '--pawn-scale': 1,
          }}
          onClick={() => canClick && onTokenClick?.(tokenIndex)}
          aria-label={`Token ${tokenIndex + 1}`}
        >
          <motion.span
            className="pawn-hop-visual"
            initial={hopEnter}
            animate={hopLand}
            transition={hopMove}
          >
            {pawnImg}
          </motion.span>
        </button>
      </div>
    ) : null;

  return (
    <>
      {pathNode}
      {yardNode && yardLayerEl ? createPortal(yardNode, yardLayerEl) : null}
    </>
  );
}
