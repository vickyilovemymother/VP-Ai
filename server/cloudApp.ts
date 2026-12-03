import express from 'express';
import helmet from 'helmet';
import { geminiRouter } from './gemini.js';
import { billingRouter, handleStripeWebhook, stripeRawBodyMiddleware } from './billing.js';
import { adminRouter, authBootstrapRouter } from './admin.js';
import { BACKEND_BRANDING } from './branding.js';
import {
  attachRequestId,
  globalApiRateLimiter,
  strictCorsMiddleware,
} from './security.js';

export function createCloudApp(options: { includeCloudFallbacks?: boolean } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(attachRequestId);
  app.use(
    helmet({
      frameguard: { action: 'deny' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false, // Enforced at edge / vercel.json for SPA + Firebase + MediaPipe WASM
    })
  );
  app.use(strictCorsMiddleware);

  // Stripe Webhook MUST receive unparsed raw body for signature verification
  app.post('/api/billing/webhook', stripeRawBodyMiddleware, handleStripeWebhook);

  app.use(express.json({ limit: '25mb' }));
  app.use('/api', globalApiRateLimiter);

  // Health Check (sanitized — zero internal host/hardware details exposed)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: BACKEND_BRANDING.appName,
      version: BACKEND_BRANDING.version,
      timestamp: new Date().toISOString(),
    });
  });

  // Auth Bootstrap & Invitation Acceptance
  app.use('/api/auth', authBootstrapRouter);

  // Billing & Subscriptions (Stripe Checkout + Portal + Status)
  app.use('/api/billing', billingRouter);

  // Admin Operations (Server-verified Custom Claims + Audit Logs)
  app.use('/api/admin', adminRouter);

  // Cloud AI Routes (Auth + Verified Email + Rate Limit + Monthly Plan Quota)
  app.use('/api/gemini', geminiRouter);
  app.use('/api/cloud', geminiRouter);

  if (options.includeCloudFallbacks) {
    app.get('/api/comfy/stats', (_req, res) => {
      res.json({
        connected: false,
        cloudOnly: true,
        gpuName: 'Cloud API Runtime',
        vramTotalGB: 0,
        vramFreeGB: 0,
        vramUsedGB: 0,
        vramPercent: 0,
        systemRamTotalGB: 0,
        systemRamFreeGB: 0,
        comfyVersion: 'Cloud',
        queueRemaining: 0,
        models: BACKEND_BRANDING.models,
      });
    });

    app.get('/api/storage/history', (_req, res) => {
      res.json([]);
    });
  }

  return app;
}
