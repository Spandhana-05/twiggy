import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

function parseCsv(value: string | undefined, fallback: string[]): string[] {
  if (!value || !value.trim()) return fallback;
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

export const mcpConfig = {
port: Number(process.env.PORT || process.env.MCP_PORT || 4001),
  host: process.env.MCP_HOST || '0.0.0.0',
  commerceApiUrl: (process.env.COMMERCE_API_URL || 'http://127.0.0.1:4000').replace(/\/+$/, ''),
  allowedOrigins: parseCsv(process.env.MCP_ALLOWED_ORIGINS, [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:4000',
  ]),
};
