let cachedApp: any = null;

// Vercel Serverless Function entrypoint handling all /api/* routes
export default async function handler(req: any, res: any) {
  try {
    if (!cachedApp) {
      // @ts-ignore - generated during buildCommand before Vercel packages functions
      const mod: any = await import('./_server.cjs');
      const createCloudApp = mod.createCloudApp || mod.default?.createCloudApp;
      if (typeof createCloudApp !== 'function') {
        throw new Error('createCloudApp export not found in _server.cjs');
      }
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
