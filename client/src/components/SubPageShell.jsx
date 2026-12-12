import { useNavigate } from 'react-router-dom';
import RushHeader from './RushHeader';

export default function SubPageShell({ title, children, className = '', onBack, end = null, d1 = false }) {
  const navigate = useNavigate();
  const back = onBack || (() => navigate(d1 ? '/home' : -1));

  if (d1) {
    return (
      <div className={`page page-sub is-d1 ${className}`.trim()}>
        <header className="d1-gamebar">
          <button type="button" className="d1-game-back" onClick={back} aria-label="Back">
            <img src="/a1-mail-back.png" alt="" />
          </button>
          <h1>{title}</h1>
          <span>{end}</span>
        </header>
        <div className="d1-gamebody">{children}</div>
      </div>
    );
  }

  return (
    <div className={`page page-rush page-sub ${className}`.trim()}>
      <div className="rush-bg-effects">
        <span className="rush-orb rush-orb-1" />
        <span className="rush-orb rush-orb-2" />
      </div>

      <RushHeader />

      <div className="sub-topbar">
        <button type="button" className="sub-back" onClick={back} aria-label="Go back">
          ←
        </button>
        <h1>{title}</h1>
        {end}
      </div>

      {children}
    </div>
  );
}
