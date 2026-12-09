import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../utils/api';
import { ADMIN_GAMES } from './gameCatalog';

function inr(value) {
  const num = Number(value) || 0;
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return '—';
  }
}

function resultClass(result) {
  const text = String(result || '');
  if (text.startsWith('Won') || text.startsWith('Cashed')) return 'admin-status admin-status--active';
  if (text.startsWith('Lost') || text.startsWith('Flew')) return 'admin-status admin-status--banned';
  return 'admin-status';
}

function GameList() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    api('/admin/games')
      .then((data) => setGames(data.games || []))
      .catch((e) => setErr(e.message || 'Could not load games'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="admin-loading">
        <div className="loader" />
      </div>
    );
  }

  const byId = new Map(games.map((game) => [game.id, game]));

  return (
    <div>
      <h1 className="admin-page-title gold-text">Games</h1>
      <p className="admin-muted" style={{ marginBottom: 16 }}>
        Tap a game to see its live activity.
      </p>
      {err && <div className="alert alert-error">{err}</div>}
      <div className="admin-game-grid">
        {ADMIN_GAMES.map((meta) => {
          const game = byId.get(meta.id) || {};
          return (
            <Link key={meta.id} to={`/admin/games/${meta.id}`} className="admin-game-card">
              <span className="admin-game-card-icon" aria-hidden>{meta.icon}</span>
              <strong>{meta.name}</strong>
              <span className="admin-muted">{game.blurb || 'Open activity'}</span>
              <span className="admin-game-card-stats">
                <em>{game.rounds ?? 0} {game.unit || 'played'}</em>
                <em>{game.today ?? 0} today</em>
                <em>{game.active ?? 0} active</em>
              </span>
              {game.boards != null && (
                <span className="admin-game-card-money">{game.boards} rounds run</span>
              )}
              <span className="admin-game-card-money">
                Stake {inr(game.stake)} · Paid {inr(game.payout)}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function GameActivity() {
  const { gameId } = useParams();
  const meta = ADMIN_GAMES.find((game) => game.id === gameId);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    setLoading(true);
    setErr('');
    api(`/admin/games/${encodeURIComponent(gameId)}/activity`)
      .then(setData)
      .catch((e) => {
        setData(null);
        setErr(e.message || 'Could not load activity');
      })
      .finally(() => setLoading(false));
  }, [gameId]);

  const game = data?.game;
  const items = data?.items || [];
  const title = game?.name || meta?.name || 'Game';

  return (
    <div>
      <Link to="/admin/games" className="admin-back-link">← All games</Link>
      <h1 className="admin-page-title gold-text">{meta?.icon ? `${meta.icon} ` : ''}{title}</h1>
      {err && <div className="alert alert-error">{err}</div>}
      {loading ? (
        <div className="admin-loading">
          <div className="loader" />
        </div>
      ) : (
        <>
          <div className="admin-stat-grid">
            <div className="admin-stat-card">
              <div className="stat-value gold-text">{game?.rounds ?? 0}</div>
              <div className="stat-label">{game?.unit ? game.unit[0].toUpperCase() + game.unit.slice(1) : 'Played'}</div>
            </div>
            <div className="admin-stat-card">
              <div className="stat-value gold-text">{game?.today ?? 0}</div>
              <div className="stat-label">Last 24 hours</div>
            </div>
            <div className="admin-stat-card">
              <div className="stat-value gold-text">{game?.active ?? 0}</div>
              <div className="stat-label">Active now</div>
            </div>
            <div className="admin-stat-card">
              <div className="stat-value gold-text">{inr(game?.stake)}</div>
              <div className="stat-label">Total stake</div>
            </div>
            <div className="admin-stat-card">
              <div className="stat-value gold-text">{inr(game?.payout)}</div>
              <div className="stat-label">Total paid</div>
            </div>
          </div>
          <p className="admin-muted" style={{ margin: '8px 0 12px' }}>
            Latest {items.length} {items.length === 1 ? 'record' : 'records'}
            {game?.lastAt ? ` · last activity ${formatDate(game.lastAt)}` : ''}
          </p>
          <div className="admin-table-wrap">
            <table className="table admin-users-table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Activity</th>
                  <th>Stake</th>
                  <th>Result</th>
                  <th>Payout</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="admin-users-empty">No activity yet</td>
                  </tr>
                ) : (
                  items.map((row) => (
                    <tr key={row.id}>
                      <td><strong>{row.player}</strong></td>
                      <td style={{ textTransform: 'capitalize' }}>{row.action}</td>
                      <td>{inr(row.stake)}</td>
                      <td><span className={resultClass(row.result)}>{row.result}</span></td>
                      <td className="gold-text">{inr(row.payout)}</td>
                      <td><small>{formatDate(row.at)}</small></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminGames() {
  const { gameId } = useParams();
  if (!gameId) return <GameList />;
  return <GameActivity />;
}
