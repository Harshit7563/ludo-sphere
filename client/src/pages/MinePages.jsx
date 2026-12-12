import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { getAvatarSrc } from '../data/kungFuPandaAvatars';

const CREDIT = new Set(['deposit', 'win', 'bonus', 'referral', 'refund']);
const TYPE_LABEL = {
  deposit: 'Deposit',
  withdraw: 'Withdraw',
  win: 'Win',
  loss: 'Lose',
  bonus: 'Bonus',
  referral: 'Referral',
  commission: 'Commission',
  refund: 'Refund',
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

function displayUid(id) {
  if (!id) return '';
  let n = 0;
  for (let i = 0; i < id.length; i += 1) n = (n * 33 + id.charCodeAt(i)) >>> 0;
  return String(10000000 + (n % 90000000));
}

function MineBar({ title, onBack, children }) {
  const navigate = useNavigate();
  return (
    <div className="d1-dep d1-minepage">
      <header className="d1-dep-bar">
        <button type="button" aria-label="Back" onClick={onBack || (() => navigate('/home?tab=mine'))}>
          <img src="/a1-mail-back.png" alt="" />
        </button>
        <h1>{title}</h1>
        <span />
      </header>
      {children}
    </div>
  );
}

function CopyIcon() {
  return (
    <svg className="d1-info-copy" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M6 16H5a2 2 0 01-2-2V5a2 2 0 012-2h9a2 2 0 012 2v1" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function MyInfo() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [note, setNote] = useState('');
  const uid = displayUid(user?.id);
  const code = user?.referral_code || '';

  const copy = (value) => {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    setNote('Copied');
  };

  return (
    <MineBar title="My Info" onBack={() => navigate('/home?tab=mine')}>
      <div className="d1-dep-scroll d1-info">
        <p className="d1-info-head">User Info</p>
        <button type="button" className="d1-info-row is-tall" onClick={() => setNote('Avatar change is not open here')}>
          <span>Avatar</span>
          <b>
            <img src={getAvatarSrc(user)} alt="" />
            <img className="d1-info-chev" src="/a1-prof-chevron.png" alt="" />
          </b>
        </button>
        <button type="button" className="d1-info-row" onClick={() => setNote('Nickname change is not open here')}>
          <span>Nickname</span>
          <b>
            {user?.username || 'Player'}
            <img className="d1-info-chev" src="/a1-prof-chevron.png" alt="" />
          </b>
        </button>
        <div className="d1-info-row">
          <span>UID</span>
          <b>
            {uid}
            <button type="button" aria-label="Copy UID" onClick={() => copy(uid)}><CopyIcon /></button>
          </b>
        </div>
        <div className="d1-info-row">
          <span>My invitation code</span>
          <b>
            {code}
            <button type="button" aria-label="Copy code" onClick={() => copy(code)}><CopyIcon /></button>
          </b>
        </div>
        <p className="d1-info-head">Other</p>
        <button type="button" className="d1-info-row" onClick={() => setNote('Bind phone is not open here')}>
          <span>Bind Phone No</span>
          <b>
            {user?.phone || 'Unbound'}
            {!user?.phone && <i />}
            <img className="d1-info-chev" src="/a1-prof-chevron.png" alt="" />
          </b>
        </button>
        <button type="button" className="d1-info-row" onClick={() => setNote('Bind invitation code is not open here')}>
          <span>Bind invitation code</span>
          <b>
            {user?.referred_by ? 'Linked' : 'Not Link'}
            {!user?.referred_by && <i />}
            <img className="d1-info-chev" src="/a1-prof-chevron.png" alt="" />
          </b>
        </button>
      </div>
      {note && <p className="d1-dep-note">{note}</p>}
    </MineBar>
  );
}

export function BalanceDetails() {
  const navigate = useNavigate();
  const [main, setMain] = useState('balance');
  const [filter, setFilter] = useState('all');
  const [rows, setRows] = useState([]);

  useEffect(() => {
    api('/wallet/transactions?limit=1000')
      .then((d) => setRows(d.transactions || []))
      .catch(() => setRows([]));
  }, []);

  const recent = useMemo(() => {
    const cut = Date.now() - 3 * 86400000;
    return rows.filter((row) => new Date(row.created_at).getTime() >= cut);
  }, [rows]);

  const visible = useMemo(() => {
    if (main === 'win') return recent.filter((row) => row.type === 'win' || row.type === 'loss');
    if (main === 'withdraw') return recent.filter((row) => row.type === 'withdraw');
    if (filter === 'income') return recent.filter((row) => CREDIT.has(row.type));
    if (filter === 'expense') return recent.filter((row) => !CREDIT.has(row.type));
    return recent;
  }, [recent, main, filter]);

  return (
    <div className="d1-dep d1-minepage d1-bal">
      <header className="d1-bal-top">
        <button type="button" aria-label="Back" onClick={() => navigate('/home?tab=mine')}>
          <img src="/a1-mail-back.png" alt="" />
        </button>
        {[
          ['balance', 'Balance'],
          ['win', 'Win or Lose'],
          ['withdraw', 'Withdraw'],
        ].map(([id, label]) => (
          <button key={id} type="button" className={main === id ? 'is-on' : ''} onClick={() => setMain(id)}>
            {label}
          </button>
        ))}
      </header>
      {main === 'balance' && (
        <div className="d1-rec-tabs">
          {[
            ['all', 'All'],
            ['income', 'Income'],
            ['expense', 'Expense'],
          ].map(([id, label]) => (
            <button key={id} type="button" className={filter === id ? 'is-on' : ''} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="d1-bal-cols">
        <span>Time</span>
        <span>Type</span>
        <span>Change</span>
        <span>Balance</span>
      </div>
      <div className="d1-dep-scroll d1-bal-list">
        {visible.length === 0 ? (
          <div className="d1-rec-empty d1-wd-empty">
            <img src="/a1-dep-empty.png" alt="" />
            <p>It is empty here</p>
          </div>
        ) : visible.map((row) => {
          const when = new Date(row.created_at);
          const credit = CREDIT.has(row.type);
          return (
            <div className="d1-bal-row" key={row.id}>
              <span>{pad2(when.getDate())}/{pad2(when.getMonth() + 1)} {pad2(when.getHours())}:{pad2(when.getMinutes())}</span>
              <span>{TYPE_LABEL[row.type] || row.type}</span>
              <b className={credit ? 'is-in' : 'is-out'}>{credit ? '+' : '-'}₹{Number(row.amount || 0)}</b>
              <span>₹{Number(row.balance_after || 0)}</span>
            </div>
          );
        })}
      </div>
      <p className="d1-bal-foot">Display the most recent 1000 records from the last 3 days</p>
    </div>
  );
}

export function CustomerService() {
  const navigate = useNavigate();
  const [note, setNote] = useState('');
  return (
    <MineBar title="Customer Service" onBack={() => navigate('/home?tab=mine')}>
      <button type="button" className="d1-svc" onClick={() => setNote('Support is not open here')}>
        <span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="#2aa4e0" />
            <path d="M17.5 7.5l-8.2 5.2 1.2 3.6 2.2-2.1 3.4 2.5 1.4-9.2z" fill="#fff" />
          </svg>
          Telegram
        </span>
        <img src="/a1-prof-chevron.png" alt="" />
      </button>
      {note && <p className="d1-dep-note">{note}</p>}
    </MineBar>
  );
}

export function GiftPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');

  const claim = () => {
    setNote(code.trim() ? 'Gift code not available' : 'please enter the gift code');
  };

  return (
    <div className="d1-dep d1-minepage d1-gift">
      <button type="button" className="d1-gift-close" aria-label="Close" onClick={() => navigate('/home?tab=mine')}>×</button>
      <div className="d1-gift-card">
        <h1>Gift</h1>
        <input
          value={code}
          maxLength={20}
          placeholder="please enter the gift code"
          onChange={(e) => setCode(e.target.value)}
        />
        <button type="button" onClick={claim}>Get Gift Code</button>
        <p>Join the community to get Daily gift code.</p>
      </div>
      {note && <p className="d1-dep-note">{note}</p>}
    </div>
  );
}

export function DownloadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [note, setNote] = useState('');
  const uid = displayUid(user?.id);

  return (
    <div className="d1-dep d1-minepage d1-down">
      <button type="button" className="d1-gift-close" aria-label="Close" onClick={() => navigate('/home?tab=mine')}>×</button>
      <div className="d1-down-card">
        <h1>Download APP</h1>
        <p>Keep your <b>Cash Safe</b> and saved with a permanent app. <b>Your app will never disappear.</b></p>
        <p>Install and open the new app. Your current app&apos;s deposit and balance <b>(UID: {uid})</b> will sync automatically.</p>
        <p>Every deposit and withdrawal has 24 hours customer service in NEW Version</p>
        <button type="button" onClick={() => setNote('App download is not open here')}>Download</button>
      </div>
      {note && <p className="d1-dep-note">{note}</p>}
    </div>
  );
}
