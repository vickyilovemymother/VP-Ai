import { createCloudApp } from './_lib/cloudApp.js';

let cachedApp: any = null;

// Vercel Serverless Function entrypoint handling all /api/* routes
export default function handler(req: any, res: any) {
  try {
    if (!cachedApp) {
      cachedApp = createCloudApp({ includeCloudFallbacks: true });
    }
    return cachedApp(req, res);
  } catch (err: any) {
    console.error('[Vercel API Init Error]:', err?.code || '', err?.message || err);
    return res.status(500).json({
      error: 'API service initialization failed',
      code: err?.code || err?.name || 'INIT_ERROR',
    });
  }
}
