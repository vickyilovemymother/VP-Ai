export default async function handler(_req: any, res: any) {
  const mods = [
    'express',
    'helmet',
    'express-rate-limit',
    'stripe',
    'zod',
    '@google/genai',
    'firebase-admin/app',
    './_lib/branding.js',
    './_lib/security.js',
    './_lib/cloudApp.js',
  ];
  const results: Record<string, string> = {};
  for (const name of mods) {
    try {
      await import(name);
      results[name] = 'ok';
    } catch (err: any) {
      results[name] = `${err?.code || err?.name || 'ERR'}:${String(err?.message || '').slice(0, 80)}`;
    }
  }
  return res.status(200).json({ ok: true, node: process.version, results });
}
