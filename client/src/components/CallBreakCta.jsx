import { motion } from 'framer-motion';

export default function CallBreakCta({ onClick }) {
  return (
    <motion.button
      type="button"
      className="cb-cta"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ scale: 1.012 }}
      onClick={onClick}
      aria-label="Play Call Break"
    >
      <span className="cb-cta-border" aria-hidden />
      <span className="cb-cta-shine" aria-hidden />

      <div className="cb-cta-top">
        <span className="cb-cta-live">
          <span className="cb-cta-live-dot" />
          CARDS
        </span>
        <span className="cb-cta-badge">Win 2×</span>
      </div>

      <div className="cb-cta-footer">
        <span className="cb-cta-mark" aria-hidden>
          ♠
        </span>
        <span className="cb-cta-copy">
          <span className="cb-cta-mode">4 players · spades trump</span>
          <span className="cb-cta-title">Call Break</span>
          <span className="cb-cta-hint">Call your tricks · beat the table</span>
        </span>
        <span className="cb-cta-action">
          <span>Play</span>
          <span aria-hidden>→</span>
        </span>
      </div>
    </motion.button>
  );
}
