import { createRequire } from 'module';

let cachedApp: any = null;

// Vercel Serverless Function entrypoint handling all /api/* routes
export default function handler(req: any, res: any) {
  try {
    if (!cachedApp) {
      const require = createRequire(import.meta.url);
      const { createCloudApp } = require('./_server.cjs');
      cachedApp = createCloudApp({ includeCloudFallbacks: true });
    }
    return cachedApp(req, res);
  } catch (err: any) {
    console.error('[Vercel API Init Error]:', err?.code || '', err?.message || err);
    return res.status(500).json({
      error: 'API service initialization failed',
      code: err?.code || 'INIT_ERROR',
    });
  }
}
