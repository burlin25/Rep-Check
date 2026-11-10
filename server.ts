import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { createSocialRouter } from './server/social';

dotenv.config();

const app = express();
const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

const aiBuckets = new Map<string, { count: number; reset: number }>();
const AI_REQUESTS_PER_IP_PER_WINDOW = 10;
const AI_REQUESTS_PER_DAY = 100;
const AI_WINDOW_MS = 15 * 60 * 1000;
let aiDailyBudget = { day: new Date().toISOString().slice(0, 10), count: 0 };

function aiRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  if (aiBuckets.size > 1000) for (const [ip, bucket] of aiBuckets) if (bucket.reset <= now) aiBuckets.delete(ip);
  let bucket = aiBuckets.get(key);
  if (!bucket || bucket.reset <= now) {
    bucket = { count: 0, reset: now + AI_WINDOW_MS };
    aiBuckets.set(key, bucket);
  }
  if (bucket.count >= AI_REQUESTS_PER_IP_PER_WINDOW) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.reset - now) / 1000)));
    return res.status(429).json({ error: 'Too many caption requests. Please try again later.' });
  }

  const today = new Date(now).toISOString().slice(0, 10);
  if (aiDailyBudget.day !== today) aiDailyBudget = { day: today, count: 0 };
  if (aiDailyBudget.count >= AI_REQUESTS_PER_DAY) {
    res.setHeader('Retry-After', '86400');
    return res.status(429).json({ error: 'The AI caption daily limit has been reached. Please try again tomorrow.' });
  }

  bucket.count += 1;
  aiDailyBudget.count += 1;
  next();
}

// The social router owns its upload limit because posts include compressed
// photos. Keep the AI endpoint small and bounded separately.
app.use('/api/social', createSocialRouter());
app.use(express.json({ limit: '32kb' }));

// Initialize Gemini Client
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not defined in the environment variables.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
};

// API Route for Gemini AI gym bro caption generation
app.post("/api/gemini/caption", aiRateLimit, async (req, res) => {
  try {
    const origin = req.get('origin');
    if (origin && origin !== `${req.protocol}://${req.get('host')}`) return res.status(403).json({ error: 'This request must come from RepCheck.' });
    const payload = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body as Record<string, unknown> : {};
    const stringValue = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
    const hashtag = stringValue(payload.hashtag, 80);
    const weight = stringValue(payload.weight, 20);
    const reps = stringValue(payload.reps, 20);
    const sets = stringValue(payload.sets, 20);
    const milestones = Array.isArray(payload.milestones)
      ? payload.milestones
          .filter((value: unknown): value is string => typeof value === 'string')
          .slice(0, 8)
          .map((value: string) => value.trim().slice(0, 120))
      : [];
    
    // Construct rich context for the funny caption
    const milestoneStr = milestones && milestones.length > 0 
      ? `Highlights reached: ${milestones.join(", ")}` 
      : "";
    
    const prompt = `Write a hilarious, lighthearted, and witty "gym bro" styled caption for a social lifting check-in.
Details of the lift:
- Hashtag / Focused Muscle: ${hashtag || "#general"}
- Active metrics: ${weight || 0} lbs for ${reps || 0} reps across ${sets || 0} sets.
- Special details: ${milestoneStr || "None"}

The tone must be pure elite gym bro satire (references to pre-workout, creatine dry scoops, anabolic window, smelling salts, getting absolutely jacked, light-weight baby, plate math, or biceps size). Make it brief (1-3 lines), funny, and highly readable. Do not use corporate, polite, or explanatory language. Just return the caption raw, without any quotation marks or intro text. Add 1-2 appropriate gym emojis.`;

    const ai = getAiClient();
    const result = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        temperature: 0.85,
        maxOutputTokens: 80,
      }
    });

    const jokeText = result.text || "Just crushed some heavy weight. The gains are real. No excuses. 🏋️‍♂️💪";
    res.json({ joke: jokeText.trim().replace(/^"|"$/g, '') });
  } catch (error: any) {
    console.error("Gemini caption error:", error);
    res.status(500).json({ error: "The AI caption service is unavailable right now." });
  }
});

async function startServer() {
  // Vite middleware for development.
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, "0.0.0.0");
  server.once('listening', () => console.log(`Server running on http://localhost:${PORT}`));
  server.once('error', (error) => {
    console.error(`Could not start RepCheck on port ${PORT}:`, error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

startServer().catch((error) => {
  console.error('Could not initialize RepCheck:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
