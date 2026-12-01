import { randomBytes, createHmac } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

if (existsSync('.env.local') || existsSync('.env.deploy')) {
  throw new Error('Environment already exists; refusing to overwrite secrets.');
}
const secret = () => randomBytes(32).toString('hex');
const jwt = secret();
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const payload = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ role: 'service_role', iss: 'mood', iat: Math.floor(Date.now() / 1000) })}`;
const service = `${payload}.${createHmac('sha256', jwt).update(payload).digest('base64url')}`;
const values = { MOOD_DB_PASSWORD: secret(), MOOD_REST_PASSWORD: secret(), MOOD_JWT_SECRET: jwt,
  SUPABASE_SERVICE_ROLE_KEY: service, SESSION_SECRET: secret(), CRON_SECRET: secret(), ADMIN_SECRET: secret(),
  NEXT_PUBLIC_APP_URL: 'https://mood.diegodella.ar' };
const lines = Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n';
writeFileSync('.env.deploy', lines, { mode: 0o600 });
writeFileSync('.env.local', lines + 'SUPABASE_REST_URL=http://127.0.0.1:35483\n', { mode: 0o600 });
console.log('Created private environment files. No secrets printed.');
