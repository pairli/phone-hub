import fs from 'node:fs';
import path from 'node:path';

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

export const config = {
  port: Number(process.env.PORT || 3001),
  dbPath: path.resolve(process.cwd(), process.env.DB_PATH || './data/phone-hub.db'),
  viewerPassword: process.env.VIEWER_PASSWORD || 'viewer123',
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  sessionSecret:
    process.env.SESSION_SECRET || 'phone-hub-default-secret-please-change-in-env',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  seedDemoData: process.env.SEED_DEMO_DATA === 'true',
};
