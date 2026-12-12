import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';

const DEPOSITS = [
  [100, 70],
  [200, 120],
  [300, 210],
  [500, 300],
  [1000, 600],
  [2000, 1200],
  [3000, 1500],
  [5000, 3500],
  [10000, 8000],
  [20000, 20000],
];

function DepositScreen() {
  const [amount, setAmount] = useState(300);
  const [promo, setPromo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const navigate = useNavigate();
  const { refreshUser } = useAuth();

  const pay = async () => {
    setBusy(true);
    setNote('');
    try {
      await api('/wallet/deposit', { method: 'POST', body: JSON.stringify({ amount }) });
      setNote(`₹${formatMoney(amount)} added`);
      refreshUser();
    } catch (e) {
      setNote(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="d1-dep">
      <header className="d1-dep-bar">
        <button type="button" aria-label="Back" onClick={() => navigate('/home')}>
          <img src="/a1-mail-back.png" alt="" />
        </button>
        <h1>Deposit</h1>
        <span>
          <button type="button" aria-label="Support" onClick={() => setNote('Support is not open here')}>
            <img src="/d1-head-support.png" alt="" />
          </button>
          <button type="button" aria-label="History" onClick={() => navigate('/wallet?view=records')}>
            <img src="/a1-dep-history.png" alt="" />
          </button>
        </span>
      </header>
      <div className="d1-dep-scroll">
        <p className="d1-dep-meta">
          <span>Deposit Amount</span>
          <span>Min:₹100</span>
          <span>Max:₹20000</span>
        </p>
        <div className="d1-dep-sum">₹{amount}</div>
        <div className="d1-dep-grid">
          {DEPOSITS.map(([value, bonus]) => {
            const on = amount === value;
            return (
              <button
                key={value}
                type="button"
                className={`d1-dep-chip ${on ? 'is-on' : ''}`}
                onClick={() => setAmount(value)}
              >
                <img src={on ? '/a1-dep-chip-on.png' : '/a1-dep-chip.png'} alt="" />
                <em>
                  <img src={on ? '/a1-dep-badge-on.png' : '/a1-dep-badge.png'} alt="" />
                  <span>+{bonus}</span>
                </em>
                <b>₹{value}</b>
              </button>
            );
          })}
        </div>
        <h2>Deposit Event<i>*</i></h2>
        <div className="d1-dep-events">
          <button type="button" className={`is-bonus ${promo ? 'is-on' : ''}`} onClick={() => setPromo(true)}>
            <img className="d1-dep-card" src="/a1-dep-promo.png" alt="" />
            <b>First deposit</b>
            <b>up to +20000</b>
            {promo && <img className="d1-dep-finger" src="/a1-dep-finger.png" alt="" />}
          </button>
          <button type="button" className={`is-plain ${promo ? '' : 'is-on'}`} onClick={() => setPromo(false)}>
            <img className="d1-dep-card" src="/a1-dep-plain.png" alt="" />
            <b>No promotion</b>
          </button>
        </div>
        <p className="d1-dep-rule">
          To participate in this promotion, your withdrawal must meet the wagering requirements.
        </p>
        <div className="d1-dep-tips">
          <p>Recharge tips:</p>
          <p>1. Each recharge will be credited within 1-5 minutes.</p>
          <p>2. After the payment is successful, please return to the a1.game recharge page to check the account balance.</p>
          <p>3. If your recharge amount has not been credited within 30 minutes, please contact customer service for help.</p>
          <p>4. If you choose not to participate in the promotion, there is no wagering requirement when withdrawing, and your account balance must be less than ₹10 before you can participate in the promotion deposit again.</p>
          <p>5. If you participate in the promotion now, you need to complete the corresponding wagering requirements when withdrawing, and your account balance must be less than ₹10 before you can choose not to participate in the promotion deposit again.</p>
          <p className="d1-dep-important">Important Tips:</p>
          <p>Do not modify the recharge amount. Avoid reusing the saved recharge code or UPL account for multiple recharges.</p>
        </div>
      </div>
      <div className="d1-dep-paybar">
        <button type="button" disabled={busy} onClick={pay}>{busy ? 'Processing...' : 'Pay Now'}</button>
      </div>
      {note && <p className="d1-dep-note">{note}</p>}
    </div>
  );
}

const RECORD_RANGES = [1, 7, 30];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function recordDate(d, sep) {
  return `${pad2(d.getDate())}${sep}${pad2(d.getMonth() + 1)}${sep}${d.getFullYear()}`;
}

function recordTime(d) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function recordOrderId(row) {
  const d = new Date(row.created_at);
  const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
  let n = 0;
  const id = String(row.id || '');
  for (let i = 0; i < id.length; i += 1) n = (n * 33 + id.charCodeAt(i)) >>> 0;
  return stamp + String(n % 10000000000).padStart(10, '0');
}

function recordStatus(status) {
  if (status === 'pending') return { text: 'Created', color: '#FFFF52', icon: '/a1-dep-clock.png' };
  if (status === 'failed' || status === 'cancelled') return { text: 'Failed', color: '#ee2326', icon: '/a1-dep-fail.png' };
  return { text: 'Successful', color: '#34ad1c', icon: '/a1-dep-ok.png' };
}

function recordMoney(n) {
  const value = Number(n) || 0;
  return Number.isInteger(value) ? String(value) : value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function DepositRecords() {
  const [days, setDays] = useState(1);
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api('/wallet/transactions?limit=200')
      .then((d) => setRows((d.transactions || []).filter((row) => row.type === 'deposit')))
      .catch(() => setRows([]))
      .finally(() => setReady(true));
  }, []);

  const now = Date.now();
  const start = new Date(now - days * 86400000);
  const visible = rows.filter((row) => new Date(row.created_at).getTime() > start.getTime());
  const total = visible.reduce((sum, row) => (
    row.status === 'failed' || row.status === 'cancelled' || row.status === 'pending' ? sum : sum + Number(row.amount || 0)
  ), 0);

  return (
    <div className="d1-dep d1-rec">
      <header className="d1-dep-bar">
        <button type="button" aria-label="Back" onClick={() => navigate('/wallet')}>
          <img src="/a1-mail-back.png" alt="" />
        </button>
        <h1>Deposit Records</h1>
        <span />
      </header>
      <div className="d1-rec-tabs">
        {RECORD_RANGES.map((value) => (
          <button
            key={value}
            type="button"
            className={days === value ? 'is-on' : ''}
            onClick={() => setDays(value)}
          >
            {value !== 1 && <img className="d1-rec-split" src="/a1-dep-split.png" alt="" />}
            {value} Days
          </button>
        ))}
      </div>
      <div className="d1-rec-range">
        <span>{recordDate(start, '-')} to {recordDate(new Date(now), '-')}</span>
        <span>Total:₹{recordMoney(total)}</span>
      </div>
      <div className="d1-rec-list">
        {visible.map((row) => {
          const when = new Date(row.created_at);
          const status = recordStatus(row.status);
          return (
            <div className="d1-rec-item" key={row.id}>
              <img src={status.icon} alt="" />
              <div className="d1-rec-time">
                <span>{recordDate(when, '/')}</span>
                <span>{recordTime(when)}</span>
              </div>
              <div className="d1-rec-order">
                <span>Order id:{recordOrderId(row)}</span>
              </div>
              <div className="d1-rec-amt">
                <b>₹{recordMoney(row.amount)}</b>
                <span style={{ color: status.color }}>{status.text}</span>
              </div>
            </div>
          );
        })}
        {ready && visible.length === 0 && (
          <div className="d1-rec-empty">
            <img src="/a1-dep-empty.png" alt="" />
            <p>No Records</p>
          </div>
        )}
      </div>
    </div>
  );
}

const WD_DOTS = new Set([1, 2, 4, 5]);

function recordIso(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function withdrawRecordView(status) {
  const ok = '/a1-wd-ok.png';
  const dot = '/a1-wd-dot.png';
  const off = '/a1-wd-dot-off.png';
  const time = '/a1-wd-time.png';
  if (status === 'completed') {
    return {
      text: 'Withdrawal Successful',
      color: '#00ff00',
      progress: '100%',
      icons: [ok, dot, dot, time, dot, dot, ok],
      steps: ['Success'],
      paid: true,
    };
  }
  if (status === 'failed' || status === 'cancelled') {
    return {
      text: 'Withdrawal Failed',
      color: '#ff0000',
      progress: '100%',
      icons: [ok, dot, dot, time, dot, dot, '/a1-wd-no.png'],
      steps: ['Denied'],
      fail: 'Withdrawal failed,check bank account info and retry',
    };
  }
  return {
    text: 'Bank payment in progress',
    color: '#ffff00',
    progress: '50%',
    icons: [ok, dot, dot, time, off, off, '/a1-wd-money.png'],
    steps: ['Bank', 'Payment'],
    dim: true,
  };
}

function WithdrawRecords() {
  const [days, setDays] = useState(1);
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api('/wallet/transactions?limit=200')
      .then((d) => setRows((d.transactions || []).filter((row) => row.type === 'withdraw')))
      .catch(() => setRows([]))
      .finally(() => setReady(true));
  }, []);

  const now = Date.now();
  const start = new Date(now - days * 86400000);
  const visible = rows.filter((row) => new Date(row.created_at).getTime() > start.getTime());
  const total = visible.reduce((sum, row) => (
    withdrawRecordView(row.status).paid ? sum + Number(row.amount || 0) : sum
  ), 0);

  return (
    <div className="d1-dep d1-rec d1-wd">
      <header className="d1-dep-bar">
        <button type="button" aria-label="Back" onClick={() => navigate('/wallet?mode=withdraw')}>
          <img src="/a1-mail-back.png" alt="" />
        </button>
        <h1>Withdrawal Records</h1>
        <span />
      </header>
      <div className="d1-rec-tabs">
        {RECORD_RANGES.map((value) => (
          <button
            key={value}
            type="button"
            className={days === value ? 'is-on' : ''}
            onClick={() => setDays(value)}
          >
            {value !== 1 && <img className="d1-rec-split" src="/a1-dep-split.png" alt="" />}
            {value} Days
          </button>
        ))}
      </div>
      <div className="d1-rec-range">
        <span>{recordIso(start)} to {recordIso(new Date(now))}</span>
        <span>Total:₹{recordMoney(total)}</span>
      </div>
      <div className="d1-rec-list">
        {visible.map((row) => {
          const when = new Date(row.created_at);
          const status = withdrawRecordView(row.status);
          return (
            <div className="d1-wd-item" key={row.id}>
              <div className="d1-wd-top">
                <div className="d1-wd-time">
                  <span>{recordDate(when, '/')}</span>
                  <span>{recordTime(when)}</span>
                </div>
                <div className="d1-wd-mid">
                  <span style={{ color: status.color }}>{status.text}</span>
                  <span>Balance No: {recordOrderId(row)}</span>
                  {status.fail && <span className="d1-wd-fail">{status.fail}</span>}
                </div>
                <div className="d1-wd-amt">
                  <span>Withdraw</span>
                  <b>₹{recordMoney(row.amount)}</b>
                </div>
              </div>
              <div className="d1-wd-progress">
                <div className="d1-wd-track">
                  <img className="d1-wd-track-bg" src="/a1-wd-track.png" alt="" />
                  <img className="d1-wd-track-on" src="/a1-wd-fill.png" alt="" style={{ width: status.progress }} />
                </div>
                <div className="d1-wd-icons">
                  {status.icons.map((src, index) => (
                    <img key={src + index} src={src} alt="" className={WD_DOTS.has(index) ? 'is-dot' : ''} />
                  ))}
                </div>
                <div className="d1-wd-steps">
                  <span>Withdraw<br />Created</span>
                  <span>Bank<br />Processing</span>
                  <span className={status.dim ? 'is-dim' : ''}>
                    {status.steps.map((line) => <span key={line}>{line}</span>)}
                  </span>
                </div>
              </div>
              <p className="d1-wd-note">The withdrawal request has been submitted and is expected to arrive within 36 hours.</p>
            </div>
          );
        })}
        {ready && visible.length === 0 && (
          <div className="d1-rec-empty d1-wd-empty">
            <img src="/a1-dep-empty.png" alt="" />
            <p>No Records</p>
          </div>
        )}
      </div>
    </div>
  );
}

const WITHDRAW_AMOUNTS = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];

function cashText(n) {
  return (Number(n) || 0).toFixed(2);
}

function WithdrawScreen() {
  const [wallet, setWallet] = useState(null);
  const [pick, setPick] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { refreshUser } = useAuth();

  useEffect(() => {
    api('/wallet').then(setWallet).catch(() => {});
  }, []);

  const balance = Number(wallet?.balance || 0);
  const amount = WITHDRAW_AMOUNTS[pick];

  const withdraw = async () => {
    if (wallet?.kycStatus === 'pending') {
      setNote('KYC review chal rahi hai. Withdraw verify hone ke baad hi hoga.');
      return;
    }
    if (wallet?.kycStatus !== 'verified') {
      setNote('Withdrawal ke liye KYC complete karna zaroori hai.');
      return;
    }
    if (balance < amount) {
      setNote('Insufficient withdrawal amount');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      const res = await api('/wallet/withdraw', { method: 'POST', body: JSON.stringify({ amount }) });
      setNote(res.message || 'Withdrawal initiated successfully');
      refreshUser();
      setWallet(await api('/wallet'));
    } catch (e) {
      setNote(e.message);
      if (e.code === 'KYC_REQUIRED') navigate('/kyc');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="d1-dep d1-wdraw">
      <header className="d1-dep-bar">
        <button type="button" aria-label="Back" onClick={() => navigate('/home')}>
          <img src="/a1-mail-back.png" alt="" />
        </button>
        <h1>Withdraw</h1>
        <span>
          <button type="button" aria-label="Support" onClick={() => setNote('Support is not open here')}>
            <img src="/d1-head-support.png" alt="" />
          </button>
          <button type="button" aria-label="History" onClick={() => navigate('/wallet?mode=withdraw&view=records')}>
            <img src="/a1-dep-history.png" alt="" />
          </button>
        </span>
      </header>
      <div className="d1-dep-scroll">
        <div className="d1-wdraw-balances">
          <div className="d1-wdraw-cash">
            <span>Cash Balance</span>
            <b>{cashText(balance)}</b>
          </div>
          <div className="d1-wdraw-avail">
            <span>Withdrawable</span>
            <b>{cashText(balance)}</b>
          </div>
        </div>
        <p className="d1-wdraw-label">Bank account</p>
        <button type="button" className="d1-wdraw-bank" onClick={() => setNote('Bank account is not open here')}>
          <img src="/a1-wd-bank.png" alt="" />
          <span>
            <b>Add New Bank Account</b>
            <small>Add a new bank account id withdraw to</small>
          </span>
          <img className="d1-wdraw-arrow" src="/a1-wd-arrow.png" alt="" />
        </button>
        <p className="d1-wdraw-label">Withdrawal Amount</p>
        <div className="d1-wdraw-grid">
          {WITHDRAW_AMOUNTS.map((value, index) => (
            <button
              key={value}
              type="button"
              className={pick === index ? 'is-on' : ''}
              onClick={() => setPick(index)}
            >
              ₹{value}
            </button>
          ))}
        </div>
        <p className="d1-wdraw-label">Betting progress</p>
        <div className="d1-wdraw-progress">
          <img src="/a1-wd-bar.png" alt="" />
          <img src="/a1-wd-bar-on.png" alt="" style={{ width: '0%' }} />
          <b>0%</b>
        </div>
        <p className="d1-wdraw-rule">You must complete 100% of the wagering requirements before you can withdraw.</p>
        <p className="d1-wdraw-rule">If you do not participate in any promotions, you do not need to complete the wagering requirements.</p>
        <div className="d1-wdraw-limits">
          <div><span>Remaining Withdrawal Limit:</span><b>₹{cashText(balance)}</b></div>
          <div><span>VIP Daily Limit:</span><b>₹0.00</b></div>
          <div><span>Free Limit:</span><b>0</b></div>
        </div>
        <div className="d1-wdraw-foot">
          <b>Remaining Withdrawal Limit:</b>
          <p>3%+₹6 of the withdrawal amount will be deducted as bank commission.</p>
          <p>Under normal circumstances, the withdrawal amount will arrive in your account in about <i>24 hours</i>.</p>
        </div>
      </div>
      <div className="d1-dep-paybar d1-wdraw-pay">
        <button type="button" disabled={busy} onClick={withdraw}>{busy ? 'Processing...' : 'Withdraw'}</button>
      </div>
      {note && <p className="d1-dep-note">{note}</p>}
    </div>
  );
}

export default function Wallet() {
  const [params] = useSearchParams();
  if (params.get('view') === 'records' && params.get('mode') === 'withdraw') return <WithdrawRecords />;
  if (params.get('view') === 'records') return <DepositRecords />;
  if (params.get('mode') === 'withdraw') return <WithdrawScreen />;
  return <DepositScreen />;
}
