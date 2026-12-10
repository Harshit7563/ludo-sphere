import bcrypt from 'bcryptjs';
import pool from '../db/pool.js';
import { pickBestMove, normalizeDifficulty } from './aiEngine.js';

const BOT_EMAIL = 'bot@ludosphere.internal';
const BOT_USERNAME = 'ludo_ai';

let BOT_USER_ID = null;
const BOT_IDS = new Set();

const EXTRA_BOTS = [
  { email: 'bot2@ludosphere.internal', username: 'ludo_ai_2', name: 'Ludo AI 2', code: 'LCAIBT2' },
  { email: 'bot3@ludosphere.internal', username: 'ludo_ai_3', name: 'Ludo AI 3', code: 'LCAIBT3' },
];

export function getBotUserId() {
  return BOT_USER_ID;
}

export async function initBotUser() {
  const bot = await ensureBotUser();
  BOT_USER_ID = bot.id;
  return bot;
}

export function isBotUser(userId) {
  if (userId == null) return false;
  if (BOT_IDS.has(String(userId))) return true;
  if (BOT_USER_ID == null) return false;
  return String(userId) === String(BOT_USER_ID);
}

/** Prefer per-game bot id (AI matches) when BOT_USER_ID cache is stale */
export function isGameBotUser(game, userId) {
  if (userId == null) return false;
  if (Array.isArray(game?.botIds) && game.botIds.some((id) => String(id) === String(userId))) return true;
  if (game?.botUserId && String(game.botUserId) === String(userId)) return true;
  return isBotUser(userId);
}

async function ensureNamedBot(spec) {
  const existing = await pool.query(
    'SELECT id, display_name FROM users WHERE email = $1 OR username = $2 LIMIT 1',
    [spec.email, spec.username]
  );
  if (existing.rows[0]) {
    BOT_IDS.add(String(existing.rows[0].id));
    return { id: existing.rows[0].id, username: existing.rows[0].display_name || spec.name };
  }
  const hash = await bcrypt.hash('bot-no-login', 12);
  const created = await pool.query(
    `INSERT INTO users (username, email, password_hash, display_name, referral_code, role)
     VALUES ($1, $2, $3, $4, $5, 'user')
     RETURNING id, display_name`,
    [spec.username, spec.email, hash, spec.name, spec.code]
  );
  const id = created.rows[0].id;
  BOT_IDS.add(String(id));
  await pool.query('INSERT INTO wallets (user_id, balance) VALUES ($1, 0) ON CONFLICT DO NOTHING', [id]);
  await pool.query('INSERT INTO leaderboard (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
  return { id, username: spec.name };
}

export async function ensureBotRoster(count) {
  const primary = await ensureBotUser();
  const roster = [primary];
  for (const spec of EXTRA_BOTS) {
    if (roster.length >= count) break;
    roster.push(await ensureNamedBot(spec));
  }
  return roster.slice(0, count);
}

export async function ensureBotUser() {
  const existing = await pool.query(
    'SELECT id, username, display_name FROM users WHERE email = $1 OR username = $2 LIMIT 1',
    [BOT_EMAIL, BOT_USERNAME]
  );
  if (existing.rows[0]) {
    BOT_USER_ID = existing.rows[0].id;
    BOT_IDS.add(String(existing.rows[0].id));
    return {
      id: existing.rows[0].id,
      username: existing.rows[0].display_name || 'Ludo AI',
    };
  }

  const hash = await bcrypt.hash('bot-no-login', 12);
  const created = await pool.query(
    `INSERT INTO users (username, email, password_hash, display_name, referral_code, role)
     VALUES ($1, $2, $3, $4, $5, 'user')
     RETURNING id, username, display_name`,
    [BOT_USERNAME, BOT_EMAIL, hash, 'Ludo AI', 'LCAIBOT']
  );

  const botId = created.rows[0].id;
  BOT_USER_ID = botId;
  BOT_IDS.add(String(botId));
  await pool.query('INSERT INTO wallets (user_id, balance) VALUES ($1, 0) ON CONFLICT DO NOTHING', [botId]);
  await pool.query('INSERT INTO leaderboard (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [botId]);

  return { id: botId, username: 'Ludo AI' };
}

/** @deprecated use pickBestMove from aiEngine — kept for botTurn */
export function pickBotMove(state, difficulty = 'medium') {
  const idx = pickBestMove(state, normalizeDifficulty(difficulty));
  return idx ?? state.movableTokens[0] ?? 0;
}

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}
