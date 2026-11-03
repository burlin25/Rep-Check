import express, { type NextFunction, type Request, type Response } from 'express';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { GroupChat, PersonalPR, WorkoutPost } from '../src/types';
import type { SocialState, SocialUser } from '../src/socialTypes';

const deriveKey = promisify(scrypt);
const COOKIE = 'repcheck_session';
const SESSION_AGE = 30 * 24 * 60 * 60 * 1000;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const AVATAR_COLORS = ['bg-violet-500', 'bg-blue-500', 'bg-emerald-500', 'bg-rose-500', 'bg-amber-500'];

interface Account {
  id: string;
  name: string;
  handle: string;
  email: string;
  passwordHash: string;
  avatarColor: string;
  joinedDate: string;
  bio: string;
  primaryGoal: string;
  following: string[];
  workoutDates: string[];
  prs: PersonalPR[];
}
interface StoredPost {
  id: string;
  userId: string;
  exercise: string;
  notes: string;
  timestamp: string;
  date: string;
  photoMime: string;
  likes: string[];
  comments: { id: string; userId: string; text: string; timestamp: string }[];
}
interface Database {
  version: 1;
  users: Account[];
  sessions: { tokenHash: string; userId: string; expires: number }[];
  posts: StoredPost[];
  groups: GroupChat[];
  messages: { id: string; groupId: string; userId: string; text: string; timestamp: string }[];
}

class ApiProblem extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** One server process owns this file; writes serialize and replace it atomically. */
function createStore(dataFile: string) {
  const empty: Database = { version: 1, users: [], sessions: [], posts: [], groups: [], messages: [] };
  let current = empty;
  const ready = readFile(dataFile, 'utf8').then(contents => {
    const parsed = JSON.parse(contents) as Database;
    if (parsed.version !== 1 || !['users', 'sessions', 'posts', 'groups', 'messages'].every(key => Array.isArray(parsed[key]))) {
      throw new Error('Invalid social data file. Restore a valid backup before restarting.');
    }
    current = parsed;
  }).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  // Attach a handler immediately, including when a corrupt store has no requests yet.
  void ready.catch(() => undefined);
  let pending = Promise.resolve();
  return {
    async read() { await ready; await pending; return current; },
    async mutate<T>(fn: (draft: Database) => T | Promise<T>): Promise<T> {
      const operation = pending.then(async () => {
        await ready;
        const draft = structuredClone(current);
        const result = await fn(draft);
        await mkdir(path.dirname(dataFile), { recursive: true, mode: 0o700 });
        const temporary = `${dataFile}.${randomUUID()}.tmp`;
        try {
          await writeFile(temporary, JSON.stringify(draft), { mode: 0o600, flag: 'wx' });
          await rename(temporary, dataFile);
        } finally {
          await unlink(temporary).catch(() => undefined);
        }
        current = draft;
        return result;
      });
      pending = operation.then(() => undefined, () => undefined);
      return operation;
    },
  };
}

function textField(value: unknown, label: string, max: number, min = 0): string {
  if (typeof value !== 'string') throw new ApiProblem(400, `${label} must be text.`);
  const text = value.trim();
  if (text.length < min || text.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) {
    throw new ApiProblem(400, `${label} must be ${min}–${max} characters.`);
  }
  return text;
}

function normalizeHandle(value: unknown): string {
  const handle = textField(value, 'Handle', 25, 3).replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_][a-z0-9_.]{2,23}$/.test(handle)) {
    throw new ApiProblem(400, 'Use 3–24 letters, numbers, underscores or dots for your handle.');
  }
  return `@${handle}`;
}

function dateKey(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new ApiProblem(400, 'Use a valid calendar date.');
  const parsed = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value || value < '2000-01-01' || parsed.getTime() > Date.now() + 36 * 60 * 60 * 1000) {
    throw new ApiProblem(400, 'Use a valid date that is not in the future.');
  }
  return value;
}

function booleanField(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new ApiProblem(400, `${label} must be true or false.`);
  return value;
}

function calculateStreak(dates: string[]): number {
  const sorted = [...new Set(dates)].sort();
  if (!sorted.length) return 0;
  let count = 1;
  for (let index = 1; index < sorted.length; index++) {
    const previous = Date.parse(`${sorted[index - 1]}T12:00:00Z`);
    const current = Date.parse(`${sorted[index]}T12:00:00Z`);
    const gap = Math.round((current - previous) / 86_400_000);
    count = gap <= 3 ? count + 1 : 1;
  }
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const daysSinceLast = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${sorted.at(-1)}T12:00:00Z`)) / 86_400_000);
  return daysSinceLast >= 4 ? 0 : count;
}

function publicUser(user: Account, viewer: Account, db: Database): SocialUser {
  return {
    id: user.id, name: user.name, handle: user.handle, bio: user.bio,
    avatarColor: user.avatarColor, joinedDate: user.joinedDate, primaryGoal: user.primaryGoal,
    streak: calculateStreak(user.workoutDates),
    followerCount: db.users.filter(other => other.following.includes(user.id)).length,
    followingCount: user.following.length,
    postCount: db.posts.filter(post => post.userId === user.id).length,
    isFollowing: viewer.following.includes(user.id),
  };
}

function hashToken(token: string): string { return createHash('sha256').update(token).digest('hex'); }
function requestToken(req: Request): string | undefined {
  const match = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(`${COOKIE}=`));
  const token = match?.slice(COOKIE.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}

function requireAccount(req: Request, db: Database): Account {
  const token = requestToken(req);
  const session = token && db.sessions.find(item => item.tokenHash === hashToken(token) && item.expires > Date.now());
  const user = session && db.users.find(item => item.id === session.userId);
  if (!user) throw new ApiProblem(401, 'Sign in to continue.');
  return user;
}

function startSession(req: Request, res: Response, db: Database, userId: string) {
  const token = randomBytes(32).toString('hex');
  const oldToken = requestToken(req);
  db.sessions = db.sessions.filter(session => session.expires > Date.now() && (!oldToken || session.tokenHash !== hashToken(oldToken)));
  // Keep a bounded number of active devices per account.
  const existing = db.sessions.filter(session => session.userId === userId);
  if (existing.length >= 10) {
    const remove = new Set(existing.slice(0, existing.length - 9).map(session => session.tokenHash));
    db.sessions = db.sessions.filter(session => !remove.has(session.tokenHash));
  }
  db.sessions.push({ tokenHash: hashToken(token), userId, expires: Date.now() + SESSION_AGE });
  // This header is sent only when the route completes after durable persistence.
  // Render and similar hosts terminate TLS at a proxy. `trust proxy` in
  // server.ts makes req.secure reflect the original HTTPS request, while the
  // production fallback keeps the session cookie secure by default.
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' || req.secure, path: '/api/social', maxAge: SESSION_AGE });
}

async function passwordHash(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${key.toString('hex')}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [algorithm, salt, encoded] = stored.split(':');
  if (algorithm !== 'scrypt' || !salt || !encoded || !/^[a-f0-9]{128}$/.test(encoded)) return false;
  const actual = await deriveKey(password, salt, 64) as Buffer;
  return timingSafeEqual(actual, Buffer.from(encoded, 'hex'));
}

function parsePhoto(value: unknown): { buffer: Buffer; mime: string } {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4 + 64) throw new ApiProblem(400, 'Add a JPEG, PNG or WebP photo under 2 MB.');
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) throw new ApiProblem(400, 'Add a JPEG, PNG or WebP photo.');
  const buffer = Buffer.from(match[2], 'base64');
  const mime = match[1];
  const valid = mime === 'image/jpeg' ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    : mime === 'image/png' ? buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  if (buffer.length < 12 || buffer.length > MAX_PHOTO_BYTES || !valid) throw new ApiProblem(400, 'The photo is invalid or larger than 2 MB.');
  return { buffer, mime };
}

function rateLimiter(max: number, windowMs: number) {
  const buckets = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    if (buckets.size > 1000) for (const [ip, bucket] of buckets) if (bucket.reset <= now) buckets.delete(ip);
    let bucket = buckets.get(key);
    if (!bucket || bucket.reset <= now) {
      if (buckets.size >= 10000 && !bucket) return next(new ApiProblem(429, 'Please try again shortly.'));
      bucket = { count: 0, reset: now + windowMs };
      buckets.set(key, bucket);
    }
    if (++bucket.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.reset - now) / 1000)));
      return next(new ApiProblem(429, 'Too many attempts. Please try again later.'));
    }
    next();
  };
}

export function createSocialRouter(options: { dataFile?: string } = {}) {
  const dataFile = path.resolve(options.dataFile ?? process.env.REP_CHECK_DATA_FILE ?? path.join(process.cwd(), '.data', 'social.json'));
  const imageDirectory = `${dataFile}.images`;
  const store = createStore(dataFile);
  const router = express.Router();

  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      // Browser writes must originate from this app. JSON-only writes also
      // prevent cross-origin form submissions when Origin is unavailable.
      const origin = req.get('origin');
      if (req.get('sec-fetch-site') === 'cross-site' || (origin && origin !== `${req.protocol}://${req.get('host')}`)) {
        return next(new ApiProblem(403, 'This request must come from RepCheck.'));
      }
      if (!req.is('application/json')) return next(new ApiProblem(415, 'Send JSON for this request.'));
    }
    next();
  });
  router.use(express.json({ limit: '3mb', strict: true }));
  router.use((req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && (!req.body || Array.isArray(req.body) || typeof req.body !== 'object')) {
      return next(new ApiProblem(400, 'Send a JSON object.'));
    }
    next();
  });
  const authLimit = rateLimiter(30, 15 * 60 * 1000);
  const writeLimit = rateLimiter(300, 5 * 60 * 1000);
  router.use((req, res, next) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? next() : writeLimit(req, res, next));

  router.post('/auth/register', authLimit, async (req, res) => {
    const name = textField(req.body.name, 'Name', 60, 1);
    const handle = normalizeHandle(req.body.handle);
    const email = textField(req.body.email, 'Email', 254, 3).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiProblem(400, 'Enter a valid email address.');
    const password = req.body.password;
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw new ApiProblem(400, 'Use a password with 8–128 characters.');
    const primaryGoal = textField(req.body.primaryGoal ?? '', 'Goal', 100);
    const hash = await passwordHash(password);
    const user = await store.mutate(db => {
      if (db.users.some(account => account.handle === handle || account.email === email)) throw new ApiProblem(409, 'That email or handle already has an account.');
      if (db.users.length >= 10000) throw new ApiProblem(503, 'Registration is temporarily full. Please contact the app owner.');
      const account: Account = {
        id: randomUUID(), name, handle, email, passwordHash: hash, primaryGoal,
        avatarColor: AVATAR_COLORS[db.users.length % AVATAR_COLORS.length], joinedDate: new Date().toISOString(),
        bio: '', following: [], workoutDates: [], prs: [],
      };
      db.users.push(account);
      startSession(req, res, db, account.id);
      return publicUser(account, account, db);
    });
    res.status(201).json({ user });
  });

  router.post('/auth/login', authLimit, async (req, res) => {
    const identifier = textField(req.body.identifier, 'Email or handle', 254, 1).toLowerCase();
    const password = req.body.password;
    if (typeof password !== 'string' || password.length > 128) throw new ApiProblem(400, 'Enter your password.');
    const db = await store.read();
    const account = db.users.find(user => user.email === identifier || user.handle === (identifier.startsWith('@') ? identifier : `@${identifier}`));
    // Equal-cost hash work on unknown users avoids a fast account-existence signal.
    const dummyHash = `scrypt:${'0'.repeat(32)}:${'0'.repeat(128)}`;
    if (!await passwordMatches(password, account?.passwordHash ?? dummyHash) || !account) throw new ApiProblem(401, 'The email, handle or password is incorrect.');
    const user = await store.mutate(draft => {
      const latest = draft.users.find(item => item.id === account.id)!;
      startSession(req, res, draft, latest.id);
      return publicUser(latest, latest, draft);
    });
    res.json({ user });
  });

  router.post('/auth/logout', async (req, res) => {
    const token = requestToken(req);
    if (token) await store.mutate(db => { db.sessions = db.sessions.filter(session => session.tokenHash !== hashToken(token)); });
    res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' || req.secure, path: '/api/social' });
    res.json({ ok: true });
  });

  router.get('/state', async (req, res) => {
    const db = await store.read();
    const account = requireAccount(req, db);
    const byId = new Map(db.users.map(user => [user.id, user]));
    // Build counts once instead of rescanning the entire feed for each profile.
    const followers = new Map<string, number>();
    const postCounts = new Map<string, number>();
    for (const user of db.users) for (const id of user.following) followers.set(id, (followers.get(id) ?? 0) + 1);
    for (const post of db.posts) postCounts.set(post.userId, (postCounts.get(post.userId) ?? 0) + 1);
    const followingIds = new Set(account.following);
    const users: SocialUser[] = db.users.map(user => ({
      id: user.id, name: user.name, handle: user.handle, bio: user.bio, avatarColor: user.avatarColor,
      joinedDate: user.joinedDate, primaryGoal: user.primaryGoal, streak: calculateStreak(user.workoutDates),
      followerCount: followers.get(user.id) ?? 0, followingCount: user.following.length,
      postCount: postCounts.get(user.id) ?? 0, isFollowing: followingIds.has(user.id),
    }));
    const groups = db.groups.filter(group => group.memberIds.includes(account.id));
    const groupIds = new Set(groups.map(group => group.id));
    const posts: WorkoutPost[] = db.posts.slice(-200).reverse().map(post => {
      const author = byId.get(post.userId)!;
      return {
        id: post.id, buddyId: author.id, buddyName: author.name, buddyHandle: author.handle,
        buddyAvatarColor: author.avatarColor, exercise: post.exercise, notes: post.notes,
        timestamp: post.timestamp, location: '', isRestDay: false, postType: 'workout',
        fistBumps: post.likes.length, hasFistBumped: post.likes.includes(account.id),
        dualImageFront: `/api/social/images/${post.id}`,
        comments: post.comments.slice(-100).map(comment => ({
          id: comment.id, buddyName: byId.get(comment.userId)!.name, text: comment.text, timestamp: comment.timestamp,
        })),
      };
    });
    const state: SocialState = {
      user: users.find(user => user.id === account.id)!, users,
      following: users.filter(user => followingIds.has(user.id)), posts,
      workoutDates: [...account.workoutDates].sort(), prs: account.prs, groups,
      groupMessages: db.messages.filter(message => groupIds.has(message.groupId)).slice(-1000).map(message => {
        const author = byId.get(message.userId)!;
        return {
          id: message.id, groupId: message.groupId, buddyId: author.id, buddyName: author.name,
          buddyAvatarColor: author.avatarColor, text: message.text, timestamp: message.timestamp,
        };
      }),
    };
    res.json(state);
  });

  router.get('/images/:id', async (req, res) => {
    const db = await store.read();
    requireAccount(req, db);
    const post = db.posts.find(item => item.id === req.params.id);
    if (!post) throw new ApiProblem(404, 'Photo not found.');
    const contents = await readFile(path.join(imageDirectory, post.id));
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('Content-Type', post.photoMime);
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.send(contents);
  });

  router.post('/follow/:id', async (req, res) => {
    const following = booleanField(req.body.following, 'Following');
    await store.mutate(db => {
      const user = requireAccount(req, db);
      const id = String(req.params.id);
      if (!db.users.some(target => target.id === id)) throw new ApiProblem(404, 'That account does not exist.');
      if (id === user.id) throw new ApiProblem(400, 'You cannot follow yourself.');
      if (following && !user.following.includes(id)) user.following.push(id);
      if (!following) user.following = user.following.filter(target => target !== id);
    });
    res.json({ ok: true });
  });

  router.post('/posts', async (req, res) => {
    // Authenticate before decoding photos or allocating image buffers.
    requireAccount(req, await store.read());
    const exercise = textField(req.body.exercise, 'Workout', 100, 1);
    const notes = textField(req.body.notes ?? '', 'Caption', 2000);
    const date = dateKey(req.body.date);
    const photo = parsePhoto(req.body.photo);
    const id = randomUUID();
    await store.mutate(async db => {
      const user = requireAccount(req, db);
      if (db.posts.length >= 10000) throw new ApiProblem(409, 'The photo library is full. Contact the app owner.');
      await mkdir(imageDirectory, { recursive: true, mode: 0o700 });
      await writeFile(path.join(imageDirectory, id), photo.buffer, { mode: 0o600, flag: 'wx' });
      db.posts.push({ id, userId: user.id, exercise, notes, date, timestamp: new Date().toISOString(), photoMime: photo.mime, likes: [], comments: [] });
      if (!user.workoutDates.includes(date)) user.workoutDates.push(date);
    }).catch(async error => {
      await unlink(path.join(imageDirectory, id)).catch(() => undefined);
      throw error;
    });
    res.status(201).json({ id });
  });

  router.post('/posts/:id/like', async (req, res) => {
    const liked = booleanField(req.body.liked, 'Liked');
    await store.mutate(db => {
      const user = requireAccount(req, db);
      const post = db.posts.find(item => item.id === req.params.id);
      if (!post) throw new ApiProblem(404, 'Post not found.');
      if (liked && !post.likes.includes(user.id)) post.likes.push(user.id);
      if (!liked) post.likes = post.likes.filter(id => id !== user.id);
    });
    res.json({ ok: true });
  });

  router.post('/posts/:id/comments', async (req, res) => {
    const text = textField(req.body.text, 'Comment', 1000, 1);
    await store.mutate(db => {
      const user = requireAccount(req, db);
      const post = db.posts.find(item => item.id === req.params.id);
      if (!post) throw new ApiProblem(404, 'Post not found.');
      if (post.comments.length >= 2000) throw new ApiProblem(409, 'This post has reached its comment limit.');
      post.comments.push({ id: randomUUID(), userId: user.id, text, timestamp: new Date().toISOString() });
    });
    res.status(201).json({ ok: true });
  });

  router.patch('/profile', async (req, res) => {
    await store.mutate(db => {
      const user = requireAccount(req, db);
      if (req.body.name !== undefined) user.name = textField(req.body.name, 'Name', 60, 1);
      if (req.body.handle !== undefined) {
        const handle = normalizeHandle(req.body.handle);
        if (db.users.some(other => other.id !== user.id && other.handle === handle)) throw new ApiProblem(409, 'That handle is already taken.');
        user.handle = handle;
      }
      if (req.body.bio !== undefined) user.bio = textField(req.body.bio, 'Bio', 240);
      if (req.body.primaryGoal !== undefined) user.primaryGoal = textField(req.body.primaryGoal, 'Goal', 100);
    });
    res.json({ ok: true });
  });

  router.post('/groups', async (req, res) => {
    const name = textField(req.body.name, 'Group name', 60, 1);
    const description = textField(req.body.description ?? '', 'Description', 240);
    const icon = textField(req.body.icon ?? '💬', 'Icon', 16, 1);
    const memberIds = req.body.memberIds;
    if (!Array.isArray(memberIds) || memberIds.length < 1 || memberIds.length > 30 || memberIds.some(id => typeof id !== 'string')) throw new ApiProblem(400, 'Choose 1–30 people you follow.');
    const group = await store.mutate(db => {
      const user = requireAccount(req, db);
      const recipients = [...new Set<string>(memberIds)].filter(id => id !== user.id);
      if (recipients.length === 0) throw new ApiProblem(400, 'Add at least one person you follow.');
      if (recipients.some(id => !db.users.some(account => account.id === id) || !user.following.includes(id))) throw new ApiProblem(400, 'You can only invite registered people you follow.');
      if (db.groups.length >= 1000) throw new ApiProblem(409, 'The group limit has been reached. Contact the app owner.');
      const created: GroupChat = { id: randomUUID(), name, description, icon, memberIds: [user.id, ...recipients] };
      db.groups.push(created);
      return created;
    });
    res.status(201).json(group);
  });

  router.post('/groups/:id/messages', async (req, res) => {
    const text = textField(req.body.text, 'Message', 2000, 1);
    await store.mutate(db => {
      const user = requireAccount(req, db);
      const group = db.groups.find(item => item.id === req.params.id && item.memberIds.includes(user.id));
      if (!group) throw new ApiProblem(404, 'Conversation not found.');
      if (db.messages.length >= 100000) throw new ApiProblem(409, 'The message limit has been reached. Contact the app owner.');
      db.messages.push({ id: randomUUID(), groupId: group.id, userId: user.id, text, timestamp: new Date().toISOString() });
    });
    res.status(201).json({ ok: true });
  });

  router.put('/prs', async (req, res) => {
    if (!Array.isArray(req.body.prs) || req.body.prs.length > 250) throw new ApiProblem(400, 'Keep up to 250 personal records.');
    const prs: PersonalPR[] = req.body.prs.map((pr: unknown) => {
      if (!pr || typeof pr !== 'object' || Array.isArray(pr)) throw new ApiProblem(400, 'Invalid personal record.');
      const item = pr as Record<string, unknown>;
      if (typeof item.weight !== 'number' || !Number.isFinite(item.weight) || item.weight < 0 || item.weight > 10000 || typeof item.reps !== 'number' || !Number.isInteger(item.reps) || item.reps < 1 || item.reps > 10000) throw new ApiProblem(400, 'Enter a valid weight and rep count.');
      return { id: textField(item.id, 'Record ID', 100, 1), exercise: textField(item.exercise, 'Exercise', 100, 1), weight: item.weight, reps: item.reps, date: dateKey(item.date) };
    });
    if (new Set(prs.map(pr => pr.id)).size !== prs.length) throw new ApiProblem(400, 'Each personal record must have a unique ID.');
    await store.mutate(db => { requireAccount(req, db).prs = prs; });
    res.json({ ok: true });
  });

  router.use((_req, _res, next) => next(new ApiProblem(404, 'API route not found.')));
  router.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ApiProblem) return res.status(error.status).json({ error: error.message });
    const parsing = error as { type?: string };
    if (parsing.type === 'entity.too.large') return res.status(413).json({ error: 'This upload is too large. Use a photo under 2 MB.' });
    if (parsing.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON request.' });
    console.error('Social API error:', error instanceof Error ? error.message : 'Unknown error');
    // Avoid sending cookie headers from a transaction whose save failed.
    res.removeHeader('Set-Cookie');
    res.status(500).json({ error: 'The server could not save or load your changes. Please try again.' });
  });
  return router;
}
