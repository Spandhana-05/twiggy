import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(appRoot, '.env') });

function parseCsv(value, fallback) {
  if (!value || !value.trim()) return fallback;
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

export const config = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '127.0.0.1',
  jwtSecret: process.env.JWT_SECRET || 'twiggy-local-dev-secret-do-not-use-in-prod-32ch',
  isDefaultSecret: !process.env.JWT_SECRET,
  tokenTtlSeconds: Number(process.env.TOKEN_TTL_SECONDS || 60 * 60 * 24 * 7),
  corsOrigins: parseCsv(process.env.CORS_ORIGINS, [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174',
  ]),
  mcpServerUrl: process.env.MCP_SERVER_URL || 'http://127.0.0.1:4001/mcp',
  seedFile: path.resolve(appRoot, process.env.SEED_FILE || '../../data/seed.json'),
  dbFile: path.resolve(appRoot, process.env.DB_FILE || './data/twiggy-store.json'),
  orderStageIntervalMs: Number(process.env.ORDER_STAGE_INTERVAL_MS || 12000),
  genie: {
    requestedProvider: (process.env.GENIE_PROVIDER || 'auto').toLowerCase(),
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    openaiBaseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  },
};

export function resolveGenieProvider(cfg = config) {
  const req = cfg.genie.requestedProvider;
  if (req === 'local') return { provider: 'local', configured: true, model: 'local-nlp-v1' };
  if (req === 'gemini') {
    return cfg.genie.geminiApiKey
      ? { provider: 'gemini', configured: true, model: cfg.genie.geminiModel }
      : { provider: 'local', configured: false, requested: 'gemini', model: 'local-nlp-v1' };
  }
  if (req === 'openai') {
    return cfg.genie.openaiApiKey
      ? { provider: 'openai', configured: true, model: cfg.genie.openaiModel }
      : { provider: 'local', configured: false, requested: 'openai', model: 'local-nlp-v1' };
  }
  if (cfg.genie.geminiApiKey) {
    return { provider: 'gemini', configured: true, model: cfg.genie.geminiModel };
  }
  if (cfg.genie.openaiApiKey) {
    return { provider: 'openai', configured: true, model: cfg.genie.openaiModel };
  }
  return { provider: 'local', configured: true, model: 'local-nlp-v1' };
}
