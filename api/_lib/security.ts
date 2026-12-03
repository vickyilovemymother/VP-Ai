import crypto from 'crypto';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import {
  initializeApp,
  getApps,
  getApp,
  cert,
  applicationDefault,
  type App,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, type Firestore } from 'firebase-admin/firestore';
import { getAppCheck } from 'firebase-admin/app-check';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

export interface AuthenticatedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  role: 'admin' | 'user';
  plan: 'free' | 'pro' | 'enterprise';
  status: 'active' | 'blocked';
  authTime: number;
  provider?: string;
  customClaims?: Record<string, any>;
}

export interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
  requestId?: string;
}

const BOOTSTRAP_SUPER_ADMINS = (
  process.env.SUPER_ADMIN_EMAILS ||
  'vicky.vignesh1020@gmail.com,vigneshwaranp@avataar.ai'
)
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

let adminInitAttempted = false;
let adminAvailable = false;

function initFirebaseAdmin(): boolean {
  if (getApps().length > 0) {
    adminAvailable = true;
    return true;
  }
  if (adminInitAttempted) {
    return adminAvailable;
  }
  adminInitAttempted = true;

  try {
    const saJsonRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const projectId =
      process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      'vp-ai-vickylive';

    if (saJsonRaw && saJsonRaw.trim().length > 0) {
      const trimmed = saJsonRaw.trim();
      const parsed = trimmed.startsWith('{')
        ? JSON.parse(trimmed)
        : JSON.parse(Buffer.from(trimmed, 'base64').toString('utf-8'));

      initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || projectId,
        storageBucket:
          process.env.FIREBASE_STORAGE_BUCKET ||
          process.env.VITE_FIREBASE_STORAGE_BUCKET ||
          `${projectId}.firebasestorage.app`,
      });
      adminAvailable = true;
      return true;
    }

    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (projectId && clientEmail && privateKey) {
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        projectId,
        storageBucket:
          process.env.FIREBASE_STORAGE_BUCKET ||
          process.env.VITE_FIREBASE_STORAGE_BUCKET ||
          `${projectId}.firebasestorage.app`,
      });
      adminAvailable = true;
      return true;
    }

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      initializeApp({
        credential: applicationDefault(),
        projectId,
      });
      adminAvailable = true;
      return true;
    }

    console.warn(
      '[Security] Firebase Admin credentials are not configured (set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY).'
    );
    adminAvailable = false;
    return false;
  } catch (err: any) {
    console.error('[Security] Failed to initialize Firebase Admin SDK:', err.message);
    adminAvailable = false;
    return false;
  }
}

export function getAdminApp(): App | null {
  if (!initFirebaseAdmin()) return null;
  return getApp();
}

export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb(): Firestore | null {
  const app = getAdminApp();
  if (!app) return null;
  const dbId = process.env.FIREBASE_DATABASE_ID || process.env.VITE_FIREBASE_DATABASE_ID || '(default)';
  if (dbId && dbId !== '(default)') {
    return getFirestore(app, dbId);
  }
  return getFirestore(app);
}

export { FieldValue };

export function isBootstrapSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return BOOTSTRAP_SUPER_ADMINS.includes(email.trim().toLowerCase());
}

export function attachRequestId(req: AuthedRequest, res: Response, next: NextFunction) {
  const rid = crypto.randomUUID();
  req.requestId = rid;
  res.setHeader('X-Request-Id', rid);
  next();
}

export function sendSafeError(
  res: Response,
  status: number,
  publicMessage: string,
  internalError?: unknown,
  requestId?: string
) {
  if (internalError) {
    const msg = internalError instanceof Error ? internalError.message : String(internalError);
    console.error(`[API Error][${requestId || 'no-id'}][${status}] ${publicMessage}: ${msg}`);
  }
  const payload: Record<string, any> = {
    error: publicMessage,
  };
  if (requestId) payload.requestId = requestId;
  return res.status(status).json(payload);
}

export function getAllowedOrigins(): string[] {
  const defaults = [
    'https://vp-ai.vickylive.com',
    'https://vp-ai-vickylive.firebaseapp.com',
    'https://vp-ai-vickylive.web.app',
  ];
  const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const devOrigins =
    process.env.NODE_ENV !== 'production'
      ? ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5173']
      : [];

  return Array.from(new Set([...defaults, ...envOrigins, ...devOrigins]));
}

export function strictCorsMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  const allowed = getAllowedOrigins();

  if (origin) {
    if (allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Firebase-AppCheck, Range'
      );
    } else if (req.path.startsWith('/api/')) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return sendSafeError(res, 401, 'Authentication required', undefined, req.requestId);
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token || token.length > 8192) {
      return sendSafeError(res, 401, 'Invalid authentication token', undefined, req.requestId);
    }

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    const adminApp = getAdminApp();
    if (!adminAuth || !adminDb || !adminApp) {
      return sendSafeError(
        res,
        503,
        'Authentication service is not configured on the server',
        'Firebase Admin SDK credentials missing',
        req.requestId
      );
    }

    if (process.env.REQUIRE_APP_CHECK === 'true') {
      const appCheckToken = req.headers['x-firebase-appcheck'];
      if (typeof appCheckToken !== 'string' || !appCheckToken) {
        return sendSafeError(res, 401, 'App Check verification required', undefined, req.requestId);
      }
      try {
        await getAppCheck(adminApp).verifyToken(appCheckToken);
      } catch (err) {
        return sendSafeError(res, 401, 'Invalid App Check token', err, req.requestId);
      }
    }

    const decoded = await adminAuth.verifyIdToken(token, true);
    const userDoc = await adminDb.collection('users').doc(decoded.uid).get();
    const userData = userDoc.exists ? userDoc.data() || {} : {};

    const status = (userData.status === 'blocked' ? 'blocked' : 'active') as 'active' | 'blocked';
    if (status === 'blocked') {
      return sendSafeError(
        res,
        403,
        'Account suspended. Please contact support.',
        undefined,
        req.requestId
      );
    }

    const email = decoded.email || userData.email || null;
    const emailVerified = Boolean(decoded.email_verified);
    const signInProvider = decoded.firebase?.sign_in_provider;

    const isClaimAdmin = decoded.admin === true;
    const isProfileAdmin = userData.role === 'admin' && emailVerified;
    const isBootstrapAdmin = isBootstrapSuperAdminEmail(email) && emailVerified;

    const role: 'admin' | 'user' = isClaimAdmin || isProfileAdmin || isBootstrapAdmin ? 'admin' : 'user';
    const planRaw = userData.plan;
    const plan: 'free' | 'pro' | 'enterprise' =
      planRaw === 'enterprise' || planRaw === 'pro' ? planRaw : 'free';

    req.authUser = {
      uid: decoded.uid,
      email,
      emailVerified,
      role,
      plan,
      status,
      authTime: decoded.auth_time || 0,
      provider: signInProvider,
      customClaims: decoded,
    };

    return next();
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'auth/id-token-revoked' || code === 'auth/user-disabled') {
      return sendSafeError(res, 401, 'Session expired or revoked. Please sign in again.', err, req.requestId);
    }
    return sendSafeError(res, 401, 'Invalid or expired authentication token', err, req.requestId);
  }
}

export function requireVerifiedEmail(req: AuthedRequest, res: Response, next: NextFunction) {
  if (process.env.REQUIRE_EMAIL_VERIFICATION === 'false') {
    return next();
  }
  const user = req.authUser;
  if (!user) {
    return sendSafeError(res, 401, 'Authentication required', undefined, req.requestId);
  }
  if (user.provider === 'password' && user.email && !user.emailVerified) {
    return sendSafeError(
      res,
      403,
      'Please verify your email address before using AI generation or billing features.',
      undefined,
      req.requestId
    );
  }
  return next();
}

export function requireAdmin(maxAuthAgeSeconds = 3600) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const user = req.authUser;
    if (!user) {
      return sendSafeError(res, 401, 'Authentication required', undefined, req.requestId);
    }
    if (user.role !== 'admin' || !user.emailVerified) {
      return sendSafeError(res, 403, 'Administrator privileges required', undefined, req.requestId);
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (maxAuthAgeSeconds > 0 && user.authTime > 0 && nowSeconds - user.authTime > maxAuthAgeSeconds) {
      return sendSafeError(
        res,
        401,
        'Recent authentication required for administrative actions. Please sign in again.',
        undefined,
        req.requestId
      );
    }
    return next();
  };
}

export async function enforceAiQuota(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const user = req.authUser;
    if (!user) {
      return sendSafeError(res, 401, 'Authentication required', undefined, req.requestId);
    }
    if (user.role === 'admin') {
      return next();
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return sendSafeError(res, 503, 'Quota service unavailable', undefined, req.requestId);
    }

    const freeLimit = Math.max(1, Number(process.env.FREE_MONTHLY_AI_LIMIT) || 15);
    const proLimit = Math.max(10, Number(process.env.PRO_MONTHLY_AI_LIMIT) || 1000);
    const enterpriseLimit = Math.max(100, Number(process.env.ENTERPRISE_MONTHLY_AI_LIMIT) || 10000);

    const limitForPlan =
      user.plan === 'enterprise' ? enterpriseLimit : user.plan === 'pro' ? proLimit : freeLimit;

    const monthKey = new Date().toISOString().slice(0, 7);
    const quotaDocRef = adminDb.collection('usage_quotas').doc(`${user.uid}_${monthKey}`);

    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(quotaDocRef);
      const currentCount = snap.exists ? Number(snap.data()?.count || 0) : 0;

      if (currentCount >= limitForPlan) {
        const quotaErr: any = new Error(
          `Monthly generation quota (${limitForPlan}) reached for your ${user.plan.toUpperCase()} plan.`
        );
        quotaErr.statusCode = 429;
        throw quotaErr;
      }

      tx.set(
        quotaDocRef,
        {
          uid: user.uid,
          month: monthKey,
          plan: user.plan,
          count: currentCount + 1,
          limit: limitForPlan,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    });

    return next();
  } catch (err: any) {
    if (err?.statusCode === 429) {
      return sendSafeError(res, 429, err.message, undefined, req.requestId);
    }
    return sendSafeError(res, 500, 'Failed to verify usage quota', err, req.requestId);
  }
}

export async function writeAuditLog(entry: {
  actorUid: string;
  actorEmail?: string | null;
  action: string;
  targetUid?: string | null;
  details?: Record<string, any>;
  ip?: string | null;
}) {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) return;
    await adminDb.collection('audit_logs').add({
      actorUid: entry.actorUid,
      actorEmail: entry.actorEmail || null,
      action: entry.action,
      targetUid: entry.targetUid || null,
      details: entry.details || {},
      ip: entry.ip || null,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.warn('[Audit Log Warning]:', (err as Error).message);
  }
}

export const globalApiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false },
  keyGenerator: (req: AuthedRequest) => req.authUser?.uid || ipKeyGenerator(req.ip || '127.0.0.1'),
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

export const aiGenerationRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false },
  keyGenerator: (req: AuthedRequest) => req.authUser?.uid || ipKeyGenerator(req.ip || '127.0.0.1'),
  message: { error: 'AI generation rate limit exceeded. Please wait a minute before retrying.' },
});

export function sanitizeUserText(input: unknown, maxLength = 800): string {
  if (typeof input !== 'string') return '';
  let clean = input.replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, ' ').trim();
  clean = clean.replace(/\b(ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:)/gi, '[filtered]');
  clean = clean.replace(/<\s*\/?\s*system[^>]*>/gi, '');
  if (clean.length > maxLength) {
    clean = clean.slice(0, maxLength);
  }
  return clean;
}

export interface ValidatedImageResult {
  ok: boolean;
  data?: string;
  mimeType?: string;
  error?: string;
}

export function validateBase64Image(
  input: unknown,
  maxBytes = 12 * 1024 * 1024
): ValidatedImageResult {
  if (typeof input !== 'string' || input.trim().length < 32) {
    return { ok: false, error: 'Image payload is missing or invalid.' };
  }
  let mimeType = 'image/png';
  let rawB64 = input.trim();

  if (rawB64.startsWith('data:')) {
    const match = rawB64.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      return { ok: false, error: 'Unsupported image format. Only PNG, JPEG, and WebP are allowed.' };
    }
    mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    rawB64 = match[2].replace(/\s+/g, '');
  } else {
    rawB64 = rawB64.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(rawB64)) {
      return { ok: false, error: 'Malformed base64 image payload.' };
    }
  }

  const estimatedBytes = Math.floor((rawB64.length * 3) / 4);
  if (estimatedBytes > maxBytes) {
    return { ok: false, error: `Image exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB).` };
  }

  return { ok: true, data: rawB64, mimeType };
}

export function resolveSafeSubpath(
  baseDir: string,
  untrustedRelative: string,
  allowedExts: string[] = ['.png', '.jpg', '.jpeg', '.webp', '.mp4', '.webm']
): string | null {
  if (!untrustedRelative || typeof untrustedRelative !== 'string') return null;
  if (untrustedRelative.includes('\0')) return null;

  const normalizedRel = untrustedRelative.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalizedRel.includes('..') || /^[a-zA-Z]:/.test(normalizedRel)) {
    return null;
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, normalizedRel);

  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }

  if (allowedExts.length > 0) {
    const ext = path.extname(resolvedTarget).toLowerCase();
    if (!allowedExts.includes(ext)) {
      return null;
    }
  }

  return resolvedTarget;
}

export function sanitizeOutputFilename(input: unknown, fallback = 'asset'): string {
  if (typeof input !== 'string' || !input.trim()) return fallback;
  const base = path.basename(input.trim()).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 80) || fallback;
}
