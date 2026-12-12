import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SpinePlayer } from '@esotericsoftware/spine-player';
import '@esotericsoftware/spine-player/dist/spine-player.css';
import { useAuth } from '../context/AuthContext';
import { getAvatarSrc } from '../data/kungFuPandaAvatars';

const LOGO = '/a1-hall-logo.png';
const BG = 'https://d1.game/jpg/hallBg-DRMveGQa.jpg';

const BANNERS = [
  'https://gm.yobao.xyz/upload/VIPcuxiao1.jpg',
  'https://gm.yobao.xyz/upload/dailicuxiaohuan1.jpg',
  'https://gm.yobao.xyz/upload/paihangbangcuxiao1.jpg',
  'https://image.91clubss.xyz/remote/channelImg/1016/promotionImgs/SignIn7Days.jpg',
  'https://gm.yobao.xyz/upload/yaoqingzhuanpan1.jpg',
];

const TICKER = [
  'Player******74 successfully withdraws ₹220',
  'Player******86 successfully withdraws ₹500',
  'Player******42 successfully withdraws ₹2000',
  'Sa*m successfully withdraws ₹2000',
  'Ra*j successfully withdraws ₹150',
  'Player******18 successfully withdraws ₹1000',
  'An*l successfully withdraws ₹300',
  'Player******27 successfully withdraws ₹800',
  'Vi*k successfully withdraws ₹5000',
  'Ne*a successfully withdraws ₹250',
  'Player******33 successfully withdraws ₹1200',
  'Su*r successfully withdraws ₹400',
  'Pr*a successfully withdraws ₹1800',
  'Player******41 successfully withdraws ₹100',
  'Ku*l successfully withdraws ₹700',
  'Mo*d successfully withdraws ₹3000',
  'Player******55 successfully withdraws ₹450',
  'Ri*a successfully withdraws ₹200',
  'De*p successfully withdraws ₹1500',
  'Player******63 successfully withdraws ₹900',
  'Ar*n successfully withdraws ₹2500',
  'Ka*l successfully withdraws ₹350',
  'Player******71 successfully withdraws ₹10000',
  'Po*a successfully withdraws ₹600',
  'Ni*a successfully withdraws ₹180',
  'Player******89 successfully withdraws ₹2200',
  'Ha*i successfully withdraws ₹500',
  'Om*r successfully withdraws ₹8000',
  'Player******91 successfully withdraws ₹750',
  'Si*a successfully withdraws ₹1100',
  'Tu*n successfully withdraws ₹280',
  'Player******07 successfully withdraws ₹4000',
  'Ga*v successfully withdraws ₹160',
  'Me*a successfully withdraws ₹650',
  'Player******12 successfully withdraws ₹1300',
  'A*sh successfully withdraws ₹320',
  'R*vi successfully withdraws ₹2100',
  'Player******29 successfully withdraws ₹480',
  'K*ran successfully withdraws ₹9000',
  'P*ya successfully withdraws ₹140',
  'Player******36 successfully withdraws ₹1750',
  'S*hil successfully withdraws ₹560',
  'N*ha successfully withdraws ₹2300',
  'Player******48 successfully withdraws ₹90',
  'V*as successfully withdraws ₹6400',
  'D*ya successfully withdraws ₹270',
  'Player******52 successfully withdraws ₹1450',
  'M*ul successfully withdraws ₹380',
  'J*tin successfully withdraws ₹3200',
  'Player******67 successfully withdraws ₹210',
  'B*nu successfully withdraws ₹870',
  'L*it successfully withdraws ₹1600',
  'Player******73 successfully withdraws ₹5400',
  'C*na successfully withdraws ₹190',
];
const TICKER_GAP = 4;
const TICKER_TRAVEL = 3.5;

const ZONES = [
  { id: 'hot', label: 'HOT', idle: '/d1-hot-idle.png', json: '/spine/hot.json', atlas: '/spine/hot.atlas', view: { x: -82.04, y: -83, width: 164.23, height: 165.35 } },
  { id: 'casino', label: 'CASINO', idle: '/d1-casino-idle.png', json: '/spine/casino.json', atlas: '/spine/casino.atlas', view: { x: -83, y: -83, width: 166, height: 166 } },
  { id: 'slot', label: 'SLOT', idle: '/d1-slot-idle.png', json: '/spine/SLOT.json', atlas: '/spine/SLOT.atlas', view: { x: -82, y: -85.58, width: 164, height: 167.58 } },
  { id: 'crash', label: 'GAMES', idle: '/d1-games-idle.png', json: '/spine/games.json', atlas: '/spine/games.atlas', view: { x: -82, y: -85.58, width: 164, height: 167.58 } },
  { id: 'fish', label: 'FISHING', idle: '/d1-fish-idle.png', json: '/spine/fishing.json', atlas: '/spine/fishing.atlas', view: { x: -82, y: -85.58, width: 164, height: 167.58 } },
];

const OURS = [
  { name: "Hold'em", path: '/poker', src: '/a1-logo-holdem.png' },
  { name: 'Rummy', path: '/rummy', src: '/a1-logo-rummy.png' },
  { name: 'Mufliss', path: '/muflis', src: '/a1-logo-mufliss.png' },
  { name: 'Call Break', path: '/call-break', src: '/a1-logo-callbreak.png' },
  { name: 'Aviator', path: '/aviator', src: '/a1-logo-aviator.png' },
  { name: 'Head & Tail', path: '/head-tail', src: '/a1-logo-headtail.png' },
  { name: 'Dragon Tiger', path: '/dragon-tiger', src: '/a1-logo-dragontiger.png' },
  { name: 'Ludo', path: '/matchmaking?mode=2p', src: '/a1-logo-ludo.png' },
  { name: 'Color', path: '/color', src: '/a1-logo-color.png' },
];

const PROMOS = [
  { title: 'VIP BONUS!!!', src: 'https://gm.yobao.xyz/upload/VIPcuxiao1.jpg' },
  { title: 'Betting Ranking Started!', src: 'https://gm.yobao.xyz/upload/paihangbangcuxiao1.jpg' },
  { title: 'VIP Card', src: 'https://image.91clubss.xyz/remote/channelImg/1016/promotionImgs/MonthlyCard.jpg' },
  { title: 'Get ₹ 500', src: 'https://gm.yobao.xyz/upload/yaoqingzhuanpan1.jpg' },
  { title: 'Free Bonus', src: 'https://gm.yobao.xyz/upload/20250115/92445b47bd68785fb08fe70e6e88d01f.jpg' },
  { title: 'Get Rich Free', src: 'https://gm.yobao.xyz/upload/dailicuxiaohuan1.jpg' },
  { title: 'Sign In 7 Days', src: 'https://image.91clubss.xyz/remote/channelImg/1016/promotionImgs/SignIn7Days.jpg' },
  { title: 'Lucky Wheel', src: 'https://gm.yobao.xyz/upload/20250222/c40216eec02fc665ee7e7efbd31ce1e6.jpg' },
];

const LADDER = [
  { amt: '₹100', have: '0', need: '/5', icon: '/a1-earn-coin1.png' },
  { amt: '₹300', have: '0', need: '/20', icon: '/a1-earn-coin1.png' },
  { amt: '₹600', have: '0', need: '/50', icon: '/a1-earn-coin2.png' },
  { amt: '₹1000', have: '0', need: '/100', icon: '/a1-earn-coin3.png' },
  { amt: '₹4000', have: '0', need: '/300', icon: '/a1-earn-coin4.png' },
];

const REBATE = [
  ['1.14%', '5.00%', '₹6000'],
  ['0.40%', '5.00%', '₹6000'],
  ['1.28%', '5.00%', '₹6000'],
];

const POSTERS = [
  { name: 'JILI', src: 'https://image.91clubss.xyz/image/JILIxiaotu.png', kind: 'provider' },
  { name: 'INOUT', src: 'https://image.91clubss.xyz/image/INOUTchangshangxiaotu.png', kind: 'provider' },
  { name: 'PG', src: 'https://image.91clubss.xyz/image/PGchangshangxiaotu.png', kind: 'provider' },
  { name: 'CRASH', src: 'https://image.yobao.xyz/image/CRASH2disiban.png', kind: 'cat', zone: 'crash' },
  { name: 'SLOTS', src: 'https://image.yobao.xyz/image/SLOTS123.png', kind: 'cat', zone: 'slot' },
  { name: 'FISHING', src: 'https://image.yobao.xyz/image/Fishing123.png', kind: 'cat', zone: 'fish' },
  { name: 'Fortune Garuda 1000', src: 'https://image.91clubss.xyz/image/FortuneGaruda100026922.png', zone: 'slot' },
  { name: 'Chicken Road 2.0', src: 'https://image.91clubss.xyz/image/E1feujiChickenRoad20.png', zone: 'crash' },
  { name: 'Fortune Gems', src: 'https://image.91clubss.xyz/image/FortuneGems.png', zone: 'slot' },
  { name: 'Fortune Gems 3', src: 'https://image.91clubss.xyz/image/FortuneGems3.png', zone: 'slot' },
  { name: 'Money Coming Expand Bets', src: 'https://image.91clubss.xyz/image/jili0811MoneyComingExpandBets.png', zone: 'slot' },
  { name: 'Super Ace', src: 'https://image.91clubss.xyz/image/SuperAce.png', zone: 'slot' },
  { name: 'Fortune Garuda 500 JACKPOT', src: 'https://image.91clubss.xyz/image/1201FortuneGaruda500JACKPOT.png', zone: 'slot' },
  { name: 'Fortune Gems 2', src: 'https://image.91clubss.xyz/image/FortuneGems2.png', zone: 'slot' },
  { name: 'Fortune Garuda 500', src: 'https://image.91clubss.xyz/image/FortuneGaruda5000509.png', zone: 'slot' },
  { name: 'Aviator pro', src: 'https://image.91clubss.xyz/image/Aviator.png', zone: 'crash', path: '/aviator' },
  { name: 'Money Coming', src: 'https://image.91clubss.xyz/image/MoneyComing.png', zone: 'slot' },
  { name: 'Treasures of Aztec', src: 'https://image.91clubss.xyz/image/TreasuresofAztecrounded.png', zone: 'slot' },
  { name: 'Fortune Coins', src: 'https://image.91clubss.xyz/image/jili0811FortuneCoins.png', zone: 'slot' },
  { name: 'Fortune Coins 2', src: 'https://image.91clubss.xyz/image/1205FortuneCoins2.png', zone: 'slot' },
  { name: 'Power Of The Kraken', src: 'https://image.91clubss.xyz/image/PowerTheKrakenyono.png', zone: 'fish' },
  { name: 'Fortune Gems Legend', src: 'https://image.91clubss.xyz/image/FortuneGemsLegend0509.png', zone: 'slot' },
  { name: 'Super Ace Deluxe', src: 'https://image.91clubss.xyz/image/SuperAceDeluxe.png', zone: 'slot' },
  { name: 'Super Ace 2', src: 'https://image.91clubss.xyz/image/jili0811SuperAce2.png', zone: 'slot' },
  { name: 'Money Rolling', src: 'https://image.91clubss.xyz/image/MoneyRolling.png', zone: 'slot' },
  { name: 'Mines', src: 'https://image.91clubss.xyz/image/Mines6.png', zone: 'crash' },
  { name: 'Crystal 777 DELUXE', src: 'https://image.91clubss.xyz/image/yy1Crystal777DELUXE.png', zone: 'slot' },
  { name: '7up7down', src: 'https://image.91clubss.xyz/image/7up7downJLIjili.png', zone: 'casino' },
  { name: 'Fortune Gems 500', src: 'https://image.91clubss.xyz/image/FortuneGems5000509.png', zone: 'slot' },
  { name: 'Piggy Bank', src: 'https://image.91clubss.xyz/image/PiggyBank.png', zone: 'slot' },
  { name: 'Crazy777 2', src: 'https://image.91clubss.xyz/image/yy1Crazy7772.png', zone: 'slot' },
  { name: '3 Aztec Temples', src: 'https://image.91clubss.xyz/image/3AztecTemples3oaks0328.png', zone: 'slot' },
  { name: 'Clover Coins 4x4', src: 'https://image.91clubss.xyz/image/CloverCoins4x40509.png', zone: 'slot' },
  { name: 'Wild Bounty Showdown', src: 'https://image.91clubss.xyz/image/WildBountyShowdown.png', zone: 'slot' },
  { name: 'Twist', src: 'https://image.91clubss.xyz/image/yy1Twist.png', zone: 'crash' },
  { name: 'Jackpot Fishing Pro', src: 'https://image.91clubss.xyz/image/1102JackpotFishingPro.png', zone: 'fish' },
  { name: 'Mega Fishing Pro', src: 'https://image.91clubss.xyz/image/1102MegaFishingPro.png', zone: 'fish' },
  { name: 'Lucky Jaguar 500', src: 'https://image.91clubss.xyz/image/LuckyJaguar5000509.png', zone: 'fish' },
  { name: 'European Roulette', src: 'https://image.91clubss.xyz/image/EuropeanRoulettejili.png', zone: 'casino' },
  { name: 'Legacy of Egypt', src: 'https://image.91clubss.xyz/image/LegacyofEgypt.png', zone: 'slot' },
  { name: 'Mega Ace', src: 'https://image.91clubss.xyz/image/MegaAce.png', zone: 'slot' },
  { name: 'Money Pot', src: 'https://image.91clubss.xyz/image/MoneyPot.png', zone: 'slot' },
];

function money(n) {
  return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function ZoneLive({ item, burst }) {
  const ref = useRef(null);

  useEffect(() => {
    const parent = ref.current;
    if (!parent) return undefined;
    const player = new SpinePlayer(parent, {
      jsonUrl: item.json,
      atlasUrl: item.atlas,
      animation: 'tanchu',
      defaultMix: 0,
      showControls: false,
      showLoading: false,
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      backgroundColor: '#00000000',
      viewport: {
        ...item.view,
        padLeft: '8%',
        padRight: '8%',
        padTop: '8%',
        padBottom: '8%',
      },
      success: (live) => {
        parent.classList.add('is-ready');
        live.setAnimation('tanchu', false);
        live.addAnimation('xunhuan', true, 0);
        live.play();
      },
    });
    return () => player.dispose();
  }, [burst, item]);

  return <div ref={ref} className="d1-zone-live" />;
}

function HeaderWheel() {
  const ref = useRef(null);

  useEffect(() => {
    const parent = ref.current;
    if (!parent) return undefined;
    const player = new SpinePlayer(parent, {
      jsonUrl: '/spine/AA_xzp/AA_xzp.json',
      atlasUrl: '/spine/AA_xzp/AA_xzp.atlas',
      animation: 'animation',
      defaultMix: 0,
      showControls: false,
      showLoading: false,
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      backgroundColor: '#00000000',
      viewport: {
        x: -84.5,
        y: -70,
        width: 169,
        height: 140,
        padLeft: '0%',
        padRight: '0%',
        padTop: '0%',
        padBottom: '0%',
      },
      success: (live) => {
        live.setAnimation('animation', true);
        live.play();
      },
    });
    return () => player.dispose();
  }, []);

  return <div ref={ref} className="d1-head-wheel" />;
}

export default function D1() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') === 'mine' ? 'mine' : 'home');
  const openTab = (id) => {
    setTab(id);
    setParams(id === 'mine' ? { tab: 'mine' } : {}, { replace: true });
  };
  const [earnTab, setEarnTab] = useState('invite');
  const [rebate, setRebate] = useState(0);
  const [zone, setZone] = useState('hot');
  const [burst, setBurst] = useState(0);
  const [banner, setBanner] = useState(0);
  const [note, setNote] = useState('');
  const [mailOpen, setMailOpen] = useState(false);
  const [mailTab, setMailTab] = useState('note');
  const [mails, setMails] = useState(() => [
    { id: 'welcome', title: 'welcome to a1.game', at: '12/12/2026 15:06:18', read: false },
  ]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBanner((index) => (index + 1) % BANNERS.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  const cards = useMemo(() => {
    if (zone === 'me') return OURS;
    if (zone === 'hot') return POSTERS;
    return POSTERS.filter((item) => item.zone === zone || (item.kind === 'cat' && item.zone === zone));
  }, [zone]);

  const pickZone = (id) => {
    setZone(id);
    setBurst((n) => n + 1);
  };

  const openCard = (item) => {
    if (item.kind === 'cat' && item.zone) {
      pickZone(item.zone);
      return;
    }
    if (item.kind === 'provider') return;
    if (item.path) {
      navigate(item.path);
      return;
    }
    setNote(`${item.name} is not open here`);
    window.setTimeout(() => setNote(''), 1600);
  };

  const ping = (text) => {
    setNote(text);
    window.setTimeout(() => setNote(''), 1600);
  };

  const shareText = `Join me on a1.game. Code: ${user?.referral_code || ''}`;

  const copyCode = () => {
    if (!user?.referral_code) {
      ping('Invite code is not ready');
      return;
    }
    navigator.clipboard?.writeText(user.referral_code);
    ping('Invite code copied');
  };

  return (
    <div className={`d1-page is-${tab}`} style={tab === 'home' ? { backgroundImage: `url(${BG})` } : undefined}>
      {(tab === 'home' || tab === 'promo') && (
      <header className="d1-top">
        <button type="button" className="d1-logo" onClick={() => navigate('/profile')} aria-label="Back to profile">
          <img src={LOGO} alt="a1.game" />
        </button>
        <div className="d1-tools">
          <button type="button" className="d1-head-wheel-slot" aria-label="Lucky wheel" onClick={() => setNote('Lucky wheel is not open here')}>
            <HeaderWheel />
          </button>
          <button type="button" aria-label="Support" onClick={() => setNote('Support is not open here')}>
            <img className="d1-head-support" src="/d1-head-support.png" alt="" />
          </button>
          <button type="button" aria-label="Telegram" onClick={() => setNote('Telegram is not open here')}>
            <img className="d1-head-telegram" src="/d1-head-telegram.png" alt="" />
          </button>
          <button type="button" className="d1-mail" aria-label="Messages" onClick={() => { setMailTab('note'); setMailOpen(true); }}>
            <img src="/d1-head-mail.png" alt="" />
            {mails.some((item) => !item.read) && <i>{mails.filter((item) => !item.read).length}</i>}
          </button>
        </div>
      </header>
      )}

      {tab === 'home' && (
        <>
          <div className="d1-banner">
            <img src={BANNERS[banner]} alt="" referrerPolicy="no-referrer" />
          </div>
          <div className="d1-marquee" aria-hidden>
            <style>{`@keyframes d1-marquee { 0% { left: 100%; } ${(TICKER_TRAVEL / (TICKER.length * TICKER_GAP)) * 100}% { left: -110%; } 100% { left: -110%; } }`}</style>
            {TICKER.map((line, index) => (
              <div
                key={line}
                className="d1-marquee-item"
                style={{
                  animationDelay: `${index * TICKER_GAP}s`,
                  animationDuration: `${TICKER.length * TICKER_GAP}s`,
                }}
              >
                <img src="/d1-ticker-horn.png" alt="" />
                <span>{line}</span>
              </div>
            ))}
          </div>
          <div className="d1-user">
            <img src={getAvatarSrc(user)} alt="" />
            <div>
              <b>{user?.username || 'Player'}</b>
              <span>Cash: ₹{money(user?.balance)}</span>
            </div>
            <button type="button" onClick={() => navigate('/wallet')}>
              <img src="/d1-deposit.png" alt="" />
              <small>Deposit</small>
            </button>
            <button type="button" onClick={() => navigate('/wallet?mode=withdraw')}>
              <img src="/d1-withdraw.png" alt="" />
              <small>Withdraw</small>
            </button>
          </div>
          <div className="d1-hall">
            <aside>
              {ZONES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={zone === item.id ? 'is-on' : ''}
                  aria-label={item.label}
                  onClick={() => pickZone(item.id)}
                >
                  <img className="d1-zone-idle" src={item.idle} alt="" />
                  {zone === item.id && <ZoneLive item={item} burst={burst} />}
                </button>
              ))}
              <button
                type="button"
                className={`d1-me ${zone === 'me' ? 'is-on' : ''}`}
                aria-label="Me"
                onClick={() => pickZone('me')}
              >
                <img className="d1-zone-idle" src="/a1-me-idle.png" alt="" />
              </button>
            </aside>
            <div className="d1-grid">
              {cards.map((item) => (
                <button key={item.name} type="button" className="d1-card" onClick={() => openCard(item)}>
                  {item.src
                    ? <img src={item.src} alt="" referrerPolicy="no-referrer" />
                    : <span className={`d1-own d1-own-${item.tone}`}>{item.mark}</span>}
                  <small>{item.name}</small>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === 'promo' && (
        <section className="d1-promo">
          {PROMOS.map((item) => (
            <button key={item.title} type="button" className="d1-promo-card" onClick={() => ping(`${item.title} is not open here`)}>
              <img src={item.src} alt="" referrerPolicy="no-referrer" />
              <span>{item.title}</span>
            </button>
          ))}
        </section>
      )}

      {tab === 'earn' && (
        <section className="d1-earn">
          <div className="d1-earn-nav">
            {[
              ['rewards', 'My Rewards'],
              ['invite', 'Invite Rewards'],
              ['rules', 'Rules'],
            ].map(([id, label]) => (
              <button key={id} type="button" className={earnTab === id ? 'is-on' : ''} onClick={() => setEarnTab(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="d1-earn-scroll">
            {earnTab === 'invite' && (
              <div className="d1-inv">
                <div className="d1-inv-stats">
                  <button type="button" className="d1-inv-stat" onClick={() => ping('Reward details are not open here')}>
                    <small>Total Rewards</small>
                    <b>₹0</b>
                    <img className="d1-inv-chev" src="/a1-earn-chev.png" alt="" />
                  </button>
                  <button type="button" className="d1-inv-stat" onClick={() => ping('Invite details are not open here')}>
                    <small>
                      Total Invites
                      <img src="/a1-earn-help.png" alt="" onClick={(event) => { event.stopPropagation(); ping('This reward is not paid here'); }} />
                    </small>
                    <b><img src="/a1-earn-person.png" alt="" />0</b>
                    <img className="d1-inv-chev" src="/a1-earn-chev.png" alt="" />
                  </button>
                </div>
                <div className="d1-inv-card">
                  <p>
                    Invite a new customer get
                    <img src="/a1-earn-help.png" alt="" onClick={() => ping('This reward is not paid here')} />
                  </p>
                  <strong>₹50 <span>Cash</span></strong>
                  <em>Invited friends get <b>₹20</b> Cash</em>
                  <button type="button" className="d1-inv-go" onClick={copyCode}>
                    <img src="/a1-earn-invite-btn.png" alt="Invite friends to get money" />
                  </button>
                  <small>Daily invite times: 0/99</small>
                </div>
                <div className="d1-inv-ladder">
                  <div className="d1-inv-ladder-h">
                    <span>Invite 300 friends to get:</span>
                    <img src="/a1-earn-help.png" alt="" onClick={() => ping('This reward is not paid here')} />
                  </div>
                  <strong>₹6000 <span>Cash</span></strong>
                  <div className="d1-inv-coins">
                    {LADDER.map((step) => (
                      <div key={step.need}>
                        <img src={step.icon} alt="" />
                        <b>{step.amt}</b>
                      </div>
                    ))}
                  </div>
                  <div className="d1-inv-track">
                    <img src="/a1-earn-bar.png" alt="" />
                    {LADDER.map((step) => <img key={step.need} className="d1-inv-point" src="/a1-earn-point.png" alt="" />)}
                  </div>
                  <div className="d1-inv-needs">
                    {LADDER.map((step) => (
                      <span key={step.need}>
                        <img src="/a1-earn-person.png" alt="" />
                        <i>{step.have}</i>{step.need}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {earnTab === 'rewards' && (
              <div className="d1-rew">
                <div className="d1-rew-club">
                  <img className="d1-rew-ribbon" src="/a1-earn-ribbon.png" alt="My team club" />
                  <button type="button" className="d1-rew-detail" onClick={() => ping('Club details are not open here')}>
                    <img src="/a1-earn-detail.png" alt="Detail" />
                  </button>
                  <div className="d1-rew-stars">
                    <span>Club stars</span>
                    <i><img src="/a1-earn-star.png" alt="" /></i>
                    <img src="/a1-earn-help.png" alt="" onClick={() => ping('This reward is not paid here')} />
                  </div>
                  <div className="d1-rew-row">
                    <img src="/a1-earn-member.png" alt="" />
                    <span>Club member</span>
                    <i><b>0/5</b></i>
                  </div>
                  <div className="d1-rew-row">
                    <img src="/a1-earn-bet.png" alt="" />
                    <span>Club bet</span>
                    <i><b>0/200,000</b></i>
                  </div>
                  <p>My rebate:</p>
                  <div className="d1-rew-rebate">
                    {[
                      ['/a1-earn-rebate1.png', 'Bet rebate', 'up to', REBATE[rebate][0]],
                      ['/a1-earn-rebate2.png', 'First deposit', 'rebate', REBATE[rebate][1]],
                      ['/a1-earn-rebate3.png', 'Invitate rewards', 'up to', REBATE[rebate][2]],
                    ].map(([icon, title, prefix, value]) => (
                      <div key={title}>
                        <img src={icon} alt="" />
                        <small>{title}<br />{prefix} <b>{value}</b></small>
                      </div>
                    ))}
                  </div>
                  <div className="d1-rew-dots">
                    <button type="button" onClick={() => setRebate((index) => (index + 2) % 3)}><img src="/a1-earn-arrow-l.png" alt="" /></button>
                    {REBATE.map((_, index) => <i key={index} className={index === rebate ? 'is-on' : ''} />)}
                    <button type="button" onClick={() => setRebate((index) => (index + 1) % 3)}><img src="/a1-earn-arrow-r.png" alt="" /></button>
                  </div>
                </div>
                <div className="d1-rew-cash">
                  <div className="d1-rew-cash-top">
                    <div>
                      <span>Withdrawable</span>
                      <strong>0.00</strong>
                    </div>
                    <button type="button" onClick={() => ping('Nothing to claim')}><img src="/a1-earn-claim.png" alt="Claim" /></button>
                    <button type="button" onClick={() => ping('Details are not open here')}><img src="/a1-earn-detail.png" alt="Detail" /></button>
                  </div>
                  <div className="d1-rew-cash-bot">
                    <div><span>Total rewards</span><b>0</b></div>
                    <div><span>Today's rewards</span><b>0</b></div>
                  </div>
                </div>
                <button type="button" className="d1-rew-invite" onClick={copyCode}>
                  <img src="/a1-earn-share.png" alt="" />
                  Invite your friends
                </button>
                <div className="d1-rew-apps">
                  <button type="button" onClick={() => window.open(`https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer')}>
                    <img src="/a1-earn-share1.png" alt="Telegram" />
                  </button>
                  <button type="button" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer')}>
                    <img src="/a1-earn-share2.png" alt="WhatsApp" />
                  </button>
                  <button type="button" onClick={copyCode}>
                    <img src="/a1-earn-share3.png" alt="Copy Link" />
                  </button>
                </div>
              </div>
            )}
            {earnTab === 'rules' && (
              <div className="d1-rul">
                <img src="/a1-earn-rules.jpg" alt="Invite rules" />
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'mine' && (
        <section className="d1-mine">
          <div className="d1-mine-bar"><h1>Profile</h1></div>
          <div className="d1-mine-body">
            <div className="d1-mine-user">
              <button type="button" className="d1-mine-ava" onClick={() => navigate('/my-info')}>
                <img src={getAvatarSrc(user)} alt="" />
                <img className="d1-mine-pencil" src="/a1-prof-pencil.png" alt="" />
              </button>
              <div className="d1-mine-who">
                <div className="d1-mine-name">
                  <b>{user?.username || 'Player'}</b>
                  <img src="/a1-prof-vip0.png" alt="VIP0" />
                </div>
                <span>₹ {money(user?.balance)}</span>
              </div>
              <button type="button" className="d1-mine-cash" onClick={() => navigate('/wallet')}>
                <img src="/a1-prof-deposit.png" alt="" />
                Deposit
              </button>
              <button type="button" className="d1-mine-cash" onClick={() => navigate('/wallet?mode=withdraw')}>
                <img src="/a1-prof-withdraw.png" alt="" />
                Withdraw
              </button>
            </div>
            <button type="button" className="d1-vip" onClick={() => ping('VIP is not open here')}>
              <img className="d1-vip-card" src="/a1-prof-card.png" alt="" />
              <img className="d1-vip-word" src="/a1-prof-viptext.png" alt="VIP 0" />
              <span className="d1-vip-line">Upgrade to VIP 1<span> with ₹5000</span> left</span>
              <img className="d1-vip-arrow" src="/a1-prof-arrow.png" alt="" />
            </button>
            <div className="d1-mine-list">
              {[
                ['My Info', '/a1-prof-info.png', () => navigate('/my-info')],
                ['Balance details', '/a1-prof-balance.png', () => navigate('/balance-details')],
                ['Gift', '/a1-prof-gift.png', () => navigate('/gift')],
                ['About us', '/a1-prof-about.png', () => navigate('/about')],
                ['Download APP', '/a1-prof-download.png', () => navigate('/download')],
                ['Updated version', '/a1-prof-version.png', () => ping('You are on the latest version'), '1.7.110'],
              ].map(([label, icon, onClick, extra]) => (
                <button key={label} type="button" onClick={onClick}>
                  <img src={icon} alt="" />
                  <span>{label}</span>
                  {extra
                    ? <em>{extra}</em>
                    : <img className="d1-mine-chev" src="/a1-prof-chevron.png" alt="" />}
                </button>
              ))}
            </div>
            <button type="button" className="d1-logout" onClick={() => { logout(); navigate('/login'); }}>
              <img src="/a1-prof-logout.png" alt="Logout" />
            </button>
          </div>
        </section>
      )}

      {mailOpen && (
        <section className="d1-mailpage">
          <div className="d1-mail-bar">
            <button type="button" onClick={() => setMailOpen(false)} aria-label="Back">
              <img src="/a1-mail-back.png" alt="" />
            </button>
            <h1>Mail</h1>
            <span />
          </div>
          <div className="d1-mail-tabs">
            {[
              ['note', 'Notification'],
              ['gift', 'Gift'],
              ['activity', 'Activity'],
            ].map(([id, label]) => (
              <button key={id} type="button" className={mailTab === id ? 'is-on' : ''} onClick={() => setMailTab(id)}>
                {label}
                {id === 'note' && mails.some((item) => !item.read) && (
                  <i className="d1-mail-badge">{mails.filter((item) => !item.read).length}</i>
                )}
              </button>
            ))}
          </div>
          <div className="d1-mail-list">
            {mailTab === 'note' && mails.map((item) => (
              <button
                key={item.id}
                type="button"
                className="d1-mail-card"
                onClick={() => setMails((list) => list.map((row) => (row.id === item.id ? { ...row, read: true } : row)))}
              >
                <img src="/a1-mail-env.png" alt="" />
                <span>
                  <b>
                    <img src="/a1-mail-flag.png" alt="" />
                    {item.title}
                    <img src="/a1-mail-flag.png" alt="" />
                  </b>
                  <small><img src="/a1-mail-clock.png" alt="" />{item.at}</small>
                </span>
              </button>
            ))}
            {(mailTab !== 'note' || mails.length === 0) && (
              <p className="d1-mail-empty">No email,please check again later.</p>
            )}
          </div>
          <div className="d1-mail-actions">
            <button
              type="button"
              onClick={() => {
                if (!mails.some((item) => item.read)) {
                  ping('No read mail');
                  return;
                }
                setMails((list) => list.filter((item) => !item.read));
              }}
            >
              <img src="/a1-mail-delete.png" alt="Delete read" />
            </button>
            <button type="button" className="is-off" onClick={() => ping('Nothing to receive')}>
              <img src="/a1-mail-receive.png" alt="Receive all" />
            </button>
          </div>
        </section>
      )}

      {note && <p className="d1-note">{note}</p>}

      <nav className="d1-nav">
        <img className="d1-nav-bar" src="/d1-nav-bar.png" alt="" />
        {[
          ['home', 'HOME', '3.72%', '/d1-nav-home-off.png', '/d1-nav-home.png'],
          ['promo', 'PROMO', '18.4%', '/d1-nav-promo.png', '/d1-nav-promo-on.png'],
          ['earn', 'EARN', '63.1%', '/d1-nav-earn.png', '/d1-nav-earn-on.png'],
          ['mine', 'MINE', '77.77%', '/d1-nav-mine.png', '/d1-nav-mine-on.png'],
        ].map(([id, label, left, icon, iconOn]) => (
          <button key={id} type="button" className={tab === id ? 'is-on' : ''} style={{ left }} onClick={() => openTab(id)}>
            <img src={tab === id ? iconOn : icon} alt="" />
            {label}
          </button>
        ))}
        <button type="button" className="d1-nav-center" onClick={() => openTab('promo')} aria-label="Get ₹500">
          <img src="/d1-nav-wheel.png" alt="" />
        </button>
      </nav>
    </div>
  );
}
