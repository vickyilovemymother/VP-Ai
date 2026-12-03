// api/_lib/cloudApp.ts
import express2 from "express";
import helmet from "helmet";

// api/_lib/gemini.ts
import { Router } from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";

// api/_lib/security.ts
import crypto from "crypto";
import {
  initializeApp,
  getApps,
  getApp,
  cert,
  applicationDefault
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAppCheck } from "firebase-admin/app-check";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
var BOOTSTRAP_SUPER_ADMINS = (process.env.SUPER_ADMIN_EMAILS || "vicky.vignesh1020@gmail.com,vigneshwaranp@avataar.ai").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
var adminInitAttempted = false;
var adminAvailable = false;
function initFirebaseAdmin() {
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
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || "vp-ai-vickylive";
    if (saJsonRaw && saJsonRaw.trim().length > 0) {
      const trimmed = saJsonRaw.trim();
      const parsed = trimmed.startsWith("{") ? JSON.parse(trimmed) : JSON.parse(Buffer.from(trimmed, "base64").toString("utf-8"));
      initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || projectId,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`
      });
      adminAvailable = true;
      return true;
    }
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (projectId && clientEmail && privateKey) {
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey
        }),
        projectId,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`
      });
      adminAvailable = true;
      return true;
    }
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      initializeApp({
        credential: applicationDefault(),
        projectId
      });
      adminAvailable = true;
      return true;
    }
    console.warn(
      "[Security] Firebase Admin credentials are not configured (set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY)."
    );
    adminAvailable = false;
    return false;
  } catch (err) {
    console.error("[Security] Failed to initialize Firebase Admin SDK:", err.message);
    adminAvailable = false;
    return false;
  }
}
function getAdminApp() {
  if (!initFirebaseAdmin()) return null;
  return getApp();
}
function getAdminAuth() {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}
function getAdminDb() {
  const app = getAdminApp();
  if (!app) return null;
  const dbId = process.env.FIREBASE_DATABASE_ID || process.env.VITE_FIREBASE_DATABASE_ID || "(default)";
  if (dbId && dbId !== "(default)") {
    return getFirestore(app, dbId);
  }
  return getFirestore(app);
}
function isBootstrapSuperAdminEmail(email) {
  if (!email) return false;
  return BOOTSTRAP_SUPER_ADMINS.includes(email.trim().toLowerCase());
}
function attachRequestId(req, res, next) {
  const rid = crypto.randomUUID();
  req.requestId = rid;
  res.setHeader("X-Request-Id", rid);
  next();
}
function sendSafeError(res, status, publicMessage, internalError, requestId) {
  if (internalError) {
    const msg = internalError instanceof Error ? internalError.message : String(internalError);
    console.error(`[API Error][${requestId || "no-id"}][${status}] ${publicMessage}: ${msg}`);
  }
  const payload = {
    error: publicMessage
  };
  if (requestId) payload.requestId = requestId;
  return res.status(status).json(payload);
}
function getAllowedOrigins() {
  const defaults = [
    "https://vp-ai.vickylive.com",
    "https://vp-ai-vickylive.firebaseapp.com",
    "https://vp-ai-vickylive.web.app"
  ];
  const envOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const devOrigins = process.env.NODE_ENV !== "production" ? ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173"] : [];
  return Array.from(/* @__PURE__ */ new Set([...defaults, ...envOrigins, ...devOrigins]));
}
function strictCorsMiddleware(req, res, next) {
  const origin = req.headers.origin;
  const allowed = getAllowedOrigins();
  if (origin) {
    if (allowed.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-Firebase-AppCheck, Range"
      );
    } else if (req.path.startsWith("/api/")) {
      return res.status(403).json({ error: "Origin not allowed" });
    }
  }
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  return next();
}
async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return sendSafeError(res, 401, "Authentication required", void 0, req.requestId);
    }
    const token = authHeader.slice("Bearer ".length).trim();
    if (!token || token.length > 8192) {
      return sendSafeError(res, 401, "Invalid authentication token", void 0, req.requestId);
    }
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    const adminApp = getAdminApp();
    if (!adminAuth || !adminDb || !adminApp) {
      return sendSafeError(
        res,
        503,
        "Authentication service is not configured on the server",
        "Firebase Admin SDK credentials missing",
        req.requestId
      );
    }
    if (process.env.REQUIRE_APP_CHECK === "true") {
      const appCheckToken = req.headers["x-firebase-appcheck"];
      if (typeof appCheckToken !== "string" || !appCheckToken) {
        return sendSafeError(res, 401, "App Check verification required", void 0, req.requestId);
      }
      try {
        await getAppCheck(adminApp).verifyToken(appCheckToken);
      } catch (err) {
        return sendSafeError(res, 401, "Invalid App Check token", err, req.requestId);
      }
    }
    const decoded = await adminAuth.verifyIdToken(token, true);
    const userDoc = await adminDb.collection("users").doc(decoded.uid).get();
    const userData = userDoc.exists ? userDoc.data() || {} : {};
    const status = userData.status === "blocked" ? "blocked" : "active";
    if (status === "blocked") {
      return sendSafeError(
        res,
        403,
        "Account suspended. Please contact support.",
        void 0,
        req.requestId
      );
    }
    const email = decoded.email || userData.email || null;
    const emailVerified = Boolean(decoded.email_verified);
    const signInProvider = decoded.firebase?.sign_in_provider;
    const isClaimAdmin = decoded.admin === true;
    const isProfileAdmin = userData.role === "admin" && emailVerified;
    const isBootstrapAdmin = isBootstrapSuperAdminEmail(email) && emailVerified;
    const role = isClaimAdmin || isProfileAdmin || isBootstrapAdmin ? "admin" : "user";
    const planRaw = userData.plan;
    const plan = planRaw === "enterprise" || planRaw === "pro" ? planRaw : "free";
    req.authUser = {
      uid: decoded.uid,
      email,
      emailVerified,
      role,
      plan,
      status,
      authTime: decoded.auth_time || 0,
      provider: signInProvider,
      customClaims: decoded
    };
    return next();
  } catch (err) {
    const code = err?.code || "";
    if (code === "auth/id-token-revoked" || code === "auth/user-disabled") {
      return sendSafeError(res, 401, "Session expired or revoked. Please sign in again.", err, req.requestId);
    }
    return sendSafeError(res, 401, "Invalid or expired authentication token", err, req.requestId);
  }
}
function requireVerifiedEmail(req, res, next) {
  if (process.env.REQUIRE_EMAIL_VERIFICATION === "false") {
    return next();
  }
  const user = req.authUser;
  if (!user) {
    return sendSafeError(res, 401, "Authentication required", void 0, req.requestId);
  }
  if (user.provider === "password" && user.email && !user.emailVerified) {
    return sendSafeError(
      res,
      403,
      "Please verify your email address before using AI generation or billing features.",
      void 0,
      req.requestId
    );
  }
  return next();
}
function requireAdmin(maxAuthAgeSeconds = 3600) {
  return (req, res, next) => {
    const user = req.authUser;
    if (!user) {
      return sendSafeError(res, 401, "Authentication required", void 0, req.requestId);
    }
    if (user.role !== "admin" || !user.emailVerified) {
      return sendSafeError(res, 403, "Administrator privileges required", void 0, req.requestId);
    }
    const nowSeconds = Math.floor(Date.now() / 1e3);
    if (maxAuthAgeSeconds > 0 && user.authTime > 0 && nowSeconds - user.authTime > maxAuthAgeSeconds) {
      return sendSafeError(
        res,
        401,
        "Recent authentication required for administrative actions. Please sign in again.",
        void 0,
        req.requestId
      );
    }
    return next();
  };
}
async function enforceAiQuota(req, res, next) {
  try {
    const user = req.authUser;
    if (!user) {
      return sendSafeError(res, 401, "Authentication required", void 0, req.requestId);
    }
    if (user.role === "admin") {
      return next();
    }
    const adminDb = getAdminDb();
    if (!adminDb) {
      return sendSafeError(res, 503, "Quota service unavailable", void 0, req.requestId);
    }
    const freeLimit = Math.max(1, Number(process.env.FREE_MONTHLY_AI_LIMIT) || 15);
    const proLimit = Math.max(10, Number(process.env.PRO_MONTHLY_AI_LIMIT) || 1e3);
    const enterpriseLimit = Math.max(100, Number(process.env.ENTERPRISE_MONTHLY_AI_LIMIT) || 1e4);
    const limitForPlan = user.plan === "enterprise" ? enterpriseLimit : user.plan === "pro" ? proLimit : freeLimit;
    const monthKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 7);
    const quotaDocRef = adminDb.collection("usage_quotas").doc(`${user.uid}_${monthKey}`);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(quotaDocRef);
      const currentCount = snap.exists ? Number(snap.data()?.count || 0) : 0;
      if (currentCount >= limitForPlan) {
        const quotaErr = new Error(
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
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    });
    return next();
  } catch (err) {
    if (err?.statusCode === 429) {
      return sendSafeError(res, 429, err.message, void 0, req.requestId);
    }
    return sendSafeError(res, 500, "Failed to verify usage quota", err, req.requestId);
  }
}
async function writeAuditLog(entry) {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) return;
    await adminDb.collection("audit_logs").add({
      actorUid: entry.actorUid,
      actorEmail: entry.actorEmail || null,
      action: entry.action,
      targetUid: entry.targetUid || null,
      details: entry.details || {},
      ip: entry.ip || null,
      createdAt: FieldValue.serverTimestamp()
    });
  } catch (err) {
    console.warn("[Audit Log Warning]:", err.message);
  }
}
var globalApiRateLimiter = rateLimit({
  windowMs: 60 * 1e3,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false },
  keyGenerator: (req) => req.authUser?.uid || ipKeyGenerator(req.ip || "127.0.0.1"),
  message: { error: "Too many requests. Please slow down and try again shortly." }
});
var aiGenerationRateLimiter = rateLimit({
  windowMs: 60 * 1e3,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false },
  keyGenerator: (req) => req.authUser?.uid || ipKeyGenerator(req.ip || "127.0.0.1"),
  message: { error: "AI generation rate limit exceeded. Please wait a minute before retrying." }
});
function sanitizeUserText(input, maxLength = 800) {
  if (typeof input !== "string") return "";
  let clean = input.replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, " ").trim();
  clean = clean.replace(/\b(ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:)/gi, "[filtered]");
  clean = clean.replace(/<\s*\/?\s*system[^>]*>/gi, "");
  if (clean.length > maxLength) {
    clean = clean.slice(0, maxLength);
  }
  return clean;
}
function validateBase64Image(input, maxBytes = 12 * 1024 * 1024) {
  if (typeof input !== "string" || input.trim().length < 32) {
    return { ok: false, error: "Image payload is missing or invalid." };
  }
  let mimeType = "image/png";
  let rawB64 = input.trim();
  if (rawB64.startsWith("data:")) {
    const match = rawB64.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      return { ok: false, error: "Unsupported image format. Only PNG, JPEG, and WebP are allowed." };
    }
    mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
    rawB64 = match[2].replace(/\s+/g, "");
  } else {
    rawB64 = rawB64.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/=]+$/.test(rawB64)) {
      return { ok: false, error: "Malformed base64 image payload." };
    }
  }
  const estimatedBytes = Math.floor(rawB64.length * 3 / 4);
  if (estimatedBytes > maxBytes) {
    return { ok: false, error: `Image exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB).` };
  }
  return { ok: true, data: rawB64, mimeType };
}

// api/_lib/gemini.ts
var defaultAi = null;
function getAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error("GEMINI_API_KEY environment variable is not configured on the server.");
  }
  if (!defaultAi) {
    defaultAi = new GoogleGenAI({ apiKey: apiKey.trim() });
  }
  return defaultAi;
}
var ALLOWED_IMAGE_MODELS = /* @__PURE__ */ new Set([
  "gemini-2.5-flash-image",
  "gemini-3.1-flash-image-preview"
]);
function resolveAllowedImageModel(requested) {
  if (typeof requested === "string" && ALLOWED_IMAGE_MODELS.has(requested.trim())) {
    return requested.trim();
  }
  return "gemini-2.5-flash-image";
}
var TEXT_MODEL = "gemini-2.5-flash";
var GenerateModelSchema = z.object({
  gender: z.string().max(40).optional(),
  age: z.string().max(20).optional(),
  ethnicity: z.string().max(60).optional(),
  skinColor: z.string().max(60).optional(),
  bodyType: z.string().max(60).optional(),
  hairStyle: z.string().max(80).optional(),
  faceDetails: z.string().max(120).optional(),
  faceExpression: z.string().max(60).optional(),
  clothing: z.string().max(200).optional(),
  lighting: z.string().max(80).optional(),
  mood: z.string().max(60).optional(),
  cameraAngle: z.string().max(80).optional(),
  background: z.string().max(120).optional(),
  customPrompt: z.string().max(800).optional()
});
var GeneratePoseSchema = z.object({
  baseImageBase64: z.string().min(32),
  poseDescription: z.string().max(300).optional(),
  background: z.string().max(120).optional(),
  gender: z.string().max(40).optional(),
  category: z.string().max(60).optional(),
  customPrompt: z.string().max(600).optional()
});
var EnhanceImageSchema = z.object({
  imageBase64: z.string().min(32),
  resolution: z.enum(["hq", "4k"]).optional(),
  compress: z.boolean().optional()
});
var PhotoshootSchema = z.object({
  modelImageBase64: z.string().min(32),
  topWearImageBase64: z.string().nullable().optional(),
  bottomWearImageBase64: z.string().nullable().optional(),
  dressImageBase64: z.string().nullable().optional(),
  prompt: z.string().max(800).optional(),
  requestedModel: z.string().max(64).optional()
});
var geminiRouter = Router();
geminiRouter.use(requireAuth, requireVerifiedEmail, aiGenerationRateLimiter);
geminiRouter.post("/generate-model", enforceAiQuota, async (req, res) => {
  try {
    const parsed = GenerateModelSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid model generation parameters", void 0, req.requestId);
    }
    const ai = getAI();
    const p = parsed.data;
    const basePrompt = `Ultra realistic fashion photography, ${sanitizeUserText(p.gender || "Female", 40)}, ${sanitizeUserText(p.age || "25", 20)} years old, ${sanitizeUserText(p.ethnicity || "Caucasian", 60)}, ${sanitizeUserText(p.skinColor || "Fair", 60)} skin, ${sanitizeUserText(p.bodyType || "Slim", 60)} body, ${sanitizeUserText(p.hairStyle || "Long wavy", 80)} hair, ${sanitizeUserText(p.faceDetails || "Symmetrical", 120)} face, ${sanitizeUserText(p.faceExpression || "Neutral", 60)} expression, wearing ${sanitizeUserText(p.clothing || "Casual streetwear", 200)}, ${sanitizeUserText(p.lighting || "Studio softbox", 80)} lighting, ${sanitizeUserText(p.mood || "Confident", 60)} mood, ${sanitizeUserText(p.cameraAngle || "Full body shot", 80)}, ${sanitizeUserText(p.background || "Studio white background", 120)}, natural skin texture, masterpiece, award-winning photography, extremely detailed, sharp focus, 8k resolution.`;
    const customDir = sanitizeUserText(p.customPrompt, 800);
    const finalPrompt = customDir ? `${basePrompt}
<user_direction>${customDir}</user_direction>` : basePrompt;
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{ parts: [{ text: finalPrompt }] }],
      config: { imageConfig: { aspectRatio: "3:4" } }
    });
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", void 0, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to generate model image", error, req.requestId);
  }
});
geminiRouter.post("/generate-pose", enforceAiQuota, async (req, res) => {
  try {
    const parsed = GeneratePoseSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid pose generation parameters", void 0, req.requestId);
    }
    const imgCheck = validateBase64Image(parsed.data.baseImageBase64);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, void 0, req.requestId);
    }
    const ai = getAI();
    const gender = sanitizeUserText(parsed.data.gender || "Female", 40);
    const poseDescription = sanitizeUserText(parsed.data.poseDescription || "Confident fashion stance", 300);
    const background = sanitizeUserText(parsed.data.background || "Keep the Same Background", 120);
    const category = sanitizeUserText(parsed.data.category || "Full Body", 60);
    const customDir = sanitizeUserText(parsed.data.customPrompt, 600);
    const backgroundPrompt = background === "Keep the Same Background" ? "The background should remain exactly the same as the provided image." : `The background should be: ${background}.`;
    let categoryInstruction = "Full body shot. Show the entire person from head to toe.";
    switch (category) {
      case "Top Wear":
        categoryInstruction = "Focus on the upper body (waist up). Medium shot. Ensure the top garment is clearly visible and well-framed.";
        break;
      case "Bottom Wear":
        categoryInstruction = "Focus on the lower body (waist down). Medium shot. Ensure the bottom garment is clearly visible and well-framed.";
        break;
      case "Dress":
        categoryInstruction = "Full body shot. Focus on the entire dress, its drape and flow.";
        break;
      case "Outerwear":
        categoryInstruction = "Full body or three-quarter shot. Focus on the jacket/coat, its texture and layering.";
        break;
      case "Bra":
      case "Panty":
      case "Swimsuit":
        categoryInstruction = "Close-up or medium shot focusing on the garment. Ensure realistic skin texture and perfect fit.";
        break;
      case "Accessories":
        categoryInstruction = "Close-up shot focusing on the accessories (bags, jewelry, etc.).";
        break;
      case "Headshot":
        categoryInstruction = "Close-up shot of the face and shoulders. Focus on facial features and expression.";
        break;
    }
    const prompt = `Generate the EXACT SAME ${gender.toUpperCase()} PERSON from the provided image in pose: ${poseDescription}.
CRITICAL INSTRUCTIONS:
1. Preserve exact garment colors, shapes, patterns, and logos.
2. Maintain identical facial features and body proportions.
3. ${backgroundPrompt}
4. ${categoryInstruction}
${customDir ? `<user_direction>${customDir}</user_direction>` : ""}
High-end fashion catalog style, ultra-photorealistic.`;
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{ parts: [{ inlineData: { mimeType: imgCheck.mimeType, data: imgCheck.data } }, { text: prompt }] }],
      config: { imageConfig: { aspectRatio: "3:4" } }
    });
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", void 0, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to generate pose", error, req.requestId);
  }
});
geminiRouter.post("/enhance-image", enforceAiQuota, async (req, res) => {
  try {
    const parsed = EnhanceImageSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid enhancement parameters", void 0, req.requestId);
    }
    const imgCheck = validateBase64Image(parsed.data.imageBase64);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, void 0, req.requestId);
    }
    const ai = getAI();
    const { resolution = "hq", compress = true } = parsed.data;
    const qualityInstruction = compress ? "Optimize for high quality while maintaining a reasonable file size." : "Preserve every pixel of detail, micro-texture, and sharp edge.";
    const prompt = resolution === "4k" ? `Upscale and enhance this image to 4K resolution. ${qualityInstruction} Preserve exact identity, face, pose, clothing, and background.` : `Enhance this image to high quality. ${qualityInstruction} Preserve exact identity, face, pose, clothing, and background.`;
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{ parts: [{ inlineData: { mimeType: imgCheck.mimeType, data: imgCheck.data } }, { text: prompt }] }],
      config: { imageConfig: { aspectRatio: "3:4" } }
    });
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", void 0, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to enhance image", error, req.requestId);
  }
});
geminiRouter.post("/designer-photoshoot", enforceAiQuota, async (req, res) => {
  try {
    const { modelImageBase64, layers, requestedModel } = req.body || {};
    const imgCheck = validateBase64Image(modelImageBase64);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, void 0, req.requestId);
    }
    if (!Array.isArray(layers) || layers.length > 15) {
      return sendSafeError(res, 400, "Invalid design layers array", void 0, req.requestId);
    }
    const ai = getAI();
    const modelName = resolveAllowedImageModel(requestedModel);
    const parts = [{ inlineData: { mimeType: imgCheck.mimeType, data: imgCheck.data } }];
    let instructions = `You are an expert AI fashion designer and photo retoucher. Modify the garments on the model in the FIRST image while preserving identity, pose, framing, background, and fabric texture.
`;
    let imageIndex = 2;
    for (const layer of layers) {
      if (!layer || !layer.visible) continue;
      const cat = sanitizeUserText(layer.category || "garment", 40).toUpperCase();
      const lName = sanitizeUserText(layer.name || "item", 60);
      instructions += `
[REGION: ${cat}]
`;
      if (layer.type === "footwear") {
        instructions += `- FOOTWEAR: Replace existing shoes with ${lName}.
`;
      } else if (layer.type === "headwear") {
        instructions += `- HEADWEAR: Apply headwear ${lName}.
`;
      } else if (layer.type === "accessory") {
        instructions += `- ACCESSORY: Add accessory ${lName}.
`;
      }
      if (layer.material?.fabricImage) {
        const fCheck = validateBase64Image(layer.material.fabricImage, 6 * 1024 * 1024);
        if (fCheck.ok) {
          parts.push({ inlineData: { mimeType: fCheck.mimeType, data: fCheck.data } });
          instructions += `- FABRIC: Apply texture from image ${imageIndex}.
`;
          imageIndex++;
        }
      } else if (typeof layer.material?.colorHex === "string" && /^#[0-9A-Fa-f]{6}$/.test(layer.material.colorHex)) {
        instructions += `- COLOR: Re-dye region to Hex ${layer.material.colorHex}.
`;
      }
      if (layer.pattern?.image) {
        const pCheck = validateBase64Image(layer.pattern.image, 6 * 1024 * 1024);
        if (pCheck.ok) {
          parts.push({ inlineData: { mimeType: pCheck.mimeType, data: pCheck.data } });
          instructions += `- PATTERN: Apply seamless print from image ${imageIndex}.
`;
          imageIndex++;
        }
      }
      for (const graphic of Array.isArray(layer.graphics) ? layer.graphics.slice(0, 5) : []) {
        if (graphic?.image) {
          const gCheck = validateBase64Image(graphic.image, 6 * 1024 * 1024);
          if (gCheck.ok) {
            parts.push({ inlineData: { mimeType: gCheck.mimeType, data: gCheck.data } });
            instructions += `- GRAPHIC/LOGO: Place graphic from image ${imageIndex} at ${sanitizeUserText(graphic.placement, 40)}.
`;
            imageIndex++;
          }
        }
      }
      if (layer.prompt) {
        instructions += `- <user_direction>${sanitizeUserText(layer.prompt, 400)}</user_direction>
`;
      }
    }
    parts.push({ text: instructions });
    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ parts }],
      config: { imageConfig: { aspectRatio: "3:4" } }
    });
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", void 0, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to generate designer photoshoot", error, req.requestId);
  }
});
geminiRouter.post("/outfit-recommendations", async (req, res) => {
  try {
    const { selectedGarments = [], allGarments = [] } = req.body || {};
    if (!Array.isArray(selectedGarments) || !Array.isArray(allGarments) || allGarments.length > 200) {
      return sendSafeError(res, 400, "Invalid catalog input", void 0, req.requestId);
    }
    const ai = getAI();
    const safeSelected = selectedGarments.slice(0, 20).map((g) => sanitizeUserText(g?.name, 80)).filter(Boolean).join(", ");
    const safeCatalog = allGarments.slice(0, 100).map((g) => `ID: ${sanitizeUserText(g?.id, 60)}, Name: ${sanitizeUserText(g?.name, 80)}, Category: ${sanitizeUserText(g?.category, 40)}`).join("\n");
    const prompt = `You are a professional fashion stylist.
Selected garments: ${safeSelected}
Suggest up to 3 matching garment IDs from this catalog:
${safeCatalog}
Return ONLY a JSON array of matching ID strings.`;
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });
    const parsedIds = z.array(z.string()).safeParse(JSON.parse(response.text || "[]"));
    const suggestedIds = parsedIds.success ? parsedIds.data : [];
    const recommended = allGarments.filter((g) => suggestedIds.includes(g.id));
    return res.json({ recommendedGarments: recommended });
  } catch (error) {
    return sendSafeError(res, 500, "Failed to get outfit recommendations", error, req.requestId);
  }
});
geminiRouter.post("/process-tryon", enforceAiQuota, async (req, res) => {
  try {
    const { userImageBase64, garments = [], prompt = "High-end fashion editorial, studio lighting.", requestedModel } = req.body || {};
    const imgCheck = validateBase64Image(userImageBase64);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, void 0, req.requestId);
    }
    if (!Array.isArray(garments) || garments.length > 6) {
      return sendSafeError(res, 400, "Invalid garments list (max 6 items)", void 0, req.requestId);
    }
    const ai = getAI();
    const modelName = resolveAllowedImageModel(requestedModel);
    const parts = [{ inlineData: { mimeType: imgCheck.mimeType, data: imgCheck.data } }];
    let instructions = `You are a Virtual Try-On AI Engine. Perform photorealistic garment transfer onto the person in the FIRST image while locking face, skin tone, pose, and proportions.
GARMENT MAPPING:
`;
    let imageIndex = 2;
    for (const garment of garments) {
      if (garment?.imageUrl) {
        const gCheck = validateBase64Image(garment.imageUrl, 8 * 1024 * 1024);
        if (gCheck.ok) {
          parts.push({ inlineData: { mimeType: gCheck.mimeType, data: gCheck.data } });
          instructions += `- Map garment in image ${imageIndex} (${sanitizeUserText(garment.category, 40)}, Brand: ${sanitizeUserText(garment.brand || "Premium", 50)}).
`;
          imageIndex++;
        }
      }
    }
    instructions += `
<user_direction>${sanitizeUserText(prompt, 600)}</user_direction>
FINAL OUTPUT: photorealistic commercial fashion quality.`;
    parts.push({ text: instructions });
    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ parts }],
      config: { imageConfig: { aspectRatio: "3:4" } }
    });
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", void 0, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Virtual Try-On processing failed", error, req.requestId);
  }
});
geminiRouter.post("/generate-photoshoot", enforceAiQuota, async (req, res) => {
  try {
    const parsed = PhotoshootSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid photoshoot parameters", void 0, req.requestId);
    }
    const { modelImageBase64, topWearImageBase64, bottomWearImageBase64, dressImageBase64, prompt, requestedModel } = parsed.data;
    const modelCheck = validateBase64Image(modelImageBase64);
    if (!modelCheck.ok) {
      return sendSafeError(res, 400, modelCheck.error, void 0, req.requestId);
    }
    const ai = getAI();
    const modelName = resolveAllowedImageModel(requestedModel);
    const parts = [{ inlineData: { mimeType: modelCheck.mimeType, data: modelCheck.data } }];
    let instructions = `You are an AI fashion photographer. Perform virtual photoshoot garment transfer preserving face, body proportions, skin tone, pose, and camera perspective of the FIRST image.
`;
    let imageIndex = 2;
    const addGarment = (label, b64) => {
      if (!b64) return;
      const gCheck = validateBase64Image(b64, 8 * 1024 * 1024);
      if (gCheck.ok) {
        parts.push({ inlineData: { mimeType: gCheck.mimeType, data: gCheck.data } });
        instructions += `- ${label}: Replace with garment in image ${imageIndex}, preserving true fabric color, fit, and texture.
`;
        imageIndex++;
      }
    };
    addGarment("TOP WEAR", topWearImageBase64);
    addGarment("BOTTOM WEAR", bottomWearImageBase64);
    addGarment("FULL DRESS", dressImageBase64);
    if (imageIndex === 2) {
      instructions += `- Preserve original clothing while applying lighting and environment styling.
`;
    }
    const safePrompt = sanitizeUserText(prompt || "High-end fashion editorial, studio lighting.", 800);
    instructions += `
<user_direction>${safePrompt}</user_direction>
Photorealistic, crisp details, studio fashion photography.`;
    parts.push({ text: instructions });
    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ parts }],
      config: { imageConfig: { aspectRatio: "3:4" } }
    });
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", void 0, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to generate photoshoot", error, req.requestId);
  }
});
geminiRouter.post("/classify-images", async (req, res) => {
  try {
    const { images = [] } = req.body || {};
    if (!Array.isArray(images) || images.length === 0 || images.length > 8) {
      return sendSafeError(res, 400, "Between 1 and 8 images required", void 0, req.requestId);
    }
    const parts = [
      {
        text: `Identify which image index corresponds to: front, back, sideLeft, sideRight. Return a JSON object mapping index to view name.`
      }
    ];
    const validImages = [];
    for (const img of images) {
      const check = validateBase64Image(img, 6 * 1024 * 1024);
      if (!check.ok) {
        return sendSafeError(res, 400, check.error, void 0, req.requestId);
      }
      validImages.push(img);
      parts.push({ inlineData: { data: check.data, mimeType: check.mimeType } });
    }
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          additionalProperties: { type: Type.STRING }
        }
      }
    });
    const mapping = JSON.parse(response.text || "{}");
    const result = {};
    Object.entries(mapping).forEach(([index, view]) => {
      const idx = parseInt(index, 10);
      if (validImages[idx] && ["front", "back", "sideLeft", "sideRight"].includes(String(view))) {
        result[String(view)] = validImages[idx];
      }
    });
    return res.json({ mapping: result });
  } catch (error) {
    return sendSafeError(res, 500, "Failed to classify images", error, req.requestId);
  }
});
geminiRouter.post("/analyze-multiview", async (req, res) => {
  try {
    const { images } = req.body || {};
    if (!images?.front || !images?.back) {
      return sendSafeError(res, 400, "Front and back images are required", void 0, req.requestId);
    }
    const frontCheck = validateBase64Image(images.front, 6 * 1024 * 1024);
    const backCheck = validateBase64Image(images.back, 6 * 1024 * 1024);
    if (!frontCheck.ok || !backCheck.ok) {
      return sendSafeError(res, 400, "Invalid front/back image format", void 0, req.requestId);
    }
    const parts = [
      { text: "Analyze multi-view garment images for 3D silhouette, alignment, and PBR material properties. Return JSON." },
      { inlineData: { data: frontCheck.data, mimeType: frontCheck.mimeType } },
      { inlineData: { data: backCheck.data, mimeType: backCheck.mimeType } }
    ];
    for (const side of [images.sideLeft, images.sideRight]) {
      if (side) {
        const sCheck = validateBase64Image(side, 6 * 1024 * 1024);
        if (sCheck.ok) parts.push({ inlineData: { data: sCheck.data, mimeType: sCheck.mimeType } });
      }
    }
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            description: { type: Type.STRING },
            consistencyScore: { type: Type.NUMBER },
            materialProperties: {
              type: Type.OBJECT,
              properties: {
                roughness: { type: Type.NUMBER },
                metallic: { type: Type.NUMBER },
                normalIntensity: { type: Type.NUMBER }
              }
            },
            reconstructionHints: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["category", "description", "consistencyScore"]
        }
      }
    });
    const analysis = JSON.parse(response.text || "{}");
    return res.json({ analysis });
  } catch (error) {
    return sendSafeError(res, 500, "Failed to analyze multi-view images", error, req.requestId);
  }
});
geminiRouter.post("/analyze-video-image", async (req, res) => {
  try {
    const imgCheck = validateBase64Image(req.body?.base64Image, 8 * 1024 * 1024);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, void 0, req.requestId);
    }
    const ai = getAI();
    const prompt = `Analyze this image for a cinematic video photoshoot. Return JSON with category, fabric, color, texture, lighting, pose, background, subject.`;
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: {
        parts: [
          { inlineData: { data: imgCheck.data, mimeType: imgCheck.mimeType } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            fabric: { type: Type.STRING },
            color: { type: Type.STRING },
            texture: { type: Type.STRING },
            lighting: { type: Type.STRING },
            pose: { type: Type.STRING },
            background: { type: Type.STRING },
            subject: { type: Type.STRING }
          },
          required: ["category", "fabric", "color", "texture", "lighting", "pose", "background", "subject"]
        }
      }
    });
    const analysis = JSON.parse(response.text || "{}");
    return res.json({ analysis });
  } catch (error) {
    return sendSafeError(res, 500, "Failed to analyze image for video", error, req.requestId);
  }
});

// api/_lib/billing.ts
import express, { Router as Router2 } from "express";
import Stripe from "stripe";
import { z as z2 } from "zod";
var stripeInstance = null;
function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !key.trim()) return null;
  if (!stripeInstance) {
    stripeInstance = new Stripe(key.trim());
  }
  return stripeInstance;
}
var CheckoutSchema = z2.object({
  planId: z2.enum(["pro", "enterprise"])
});
function getServerPriceId(planId) {
  if (planId === "pro") {
    return process.env.STRIPE_PRICE_ID_PRO || null;
  }
  if (planId === "enterprise") {
    return process.env.STRIPE_PRICE_ID_ENTERPRISE || null;
  }
  return null;
}
function resolveSafeAppOrigin(req) {
  const origin = req.headers.origin;
  const allowed = getAllowedOrigins();
  if (origin && allowed.includes(origin)) {
    return origin;
  }
  return process.env.PUBLIC_APP_URL || "https://vp-ai.vickylive.com";
}
var billingRouter = Router2();
billingRouter.get("/status", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const adminDb = getAdminDb();
    if (!adminDb) {
      return sendSafeError(res, 503, "Billing database unavailable", void 0, req.requestId);
    }
    const userSnap = await adminDb.collection("users").doc(user.uid).get();
    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const monthKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 7);
    const quotaSnap = await adminDb.collection("usage_quotas").doc(`${user.uid}_${monthKey}`).get();
    const quotaData = quotaSnap.exists ? quotaSnap.data() || {} : {};
    return res.json({
      plan: user.plan,
      billingStatus: userData.billingStatus || "active",
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID_PRO),
      usage: {
        month: monthKey,
        count: Number(quotaData.count || 0),
        limit: user.plan === "enterprise" ? Number(process.env.ENTERPRISE_MONTHLY_AI_LIMIT) || 1e4 : user.plan === "pro" ? Number(process.env.PRO_MONTHLY_AI_LIMIT) || 1e3 : Number(process.env.FREE_MONTHLY_AI_LIMIT) || 15
      }
    });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to load billing status", err, req.requestId);
  }
});
billingRouter.post("/create-checkout-session", requireAuth, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) {
      return sendSafeError(
        res,
        503,
        "Online card checkout is not configured yet. Please configure STRIPE_SECRET_KEY in server environment variables.",
        "Missing STRIPE_SECRET_KEY",
        req.requestId
      );
    }
    const parsed = CheckoutSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid subscription plan selected", void 0, req.requestId);
    }
    const { planId } = parsed.data;
    const priceId = getServerPriceId(planId);
    if (!priceId) {
      return sendSafeError(
        res,
        503,
        `Plan "${planId}" price configuration is missing on the server.`,
        `Missing STRIPE_PRICE_ID_${planId.toUpperCase()}`,
        req.requestId
      );
    }
    const user = req.authUser;
    const adminDb = getAdminDb();
    if (!adminDb) {
      return sendSafeError(res, 503, "Database unavailable", void 0, req.requestId);
    }
    const userRef = adminDb.collection("users").doc(user.uid);
    const userSnap = await userRef.get();
    const existingCustomerId = userSnap.exists ? userSnap.data()?.stripeCustomerId : void 0;
    const appOrigin = resolveSafeAppOrigin(req);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      ...existingCustomerId ? { customer: existingCustomerId } : user.email ? { customer_email: user.email } : {},
      client_reference_id: user.uid,
      metadata: {
        uid: user.uid,
        planId
      },
      subscription_data: {
        metadata: {
          uid: user.uid,
          planId
        }
      },
      allow_promotion_codes: false,
      success_url: `${appOrigin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appOrigin}/?checkout=cancelled`
    });
    await writeAuditLog({
      actorUid: user.uid,
      actorEmail: user.email,
      action: "billing.checkout_created",
      targetUid: user.uid,
      details: { planId, sessionId: session.id, livemode: session.livemode },
      ip: req.ip || null
    });
    return res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to create secure checkout session", err, req.requestId);
  }
});
billingRouter.post("/create-portal-session", requireAuth, async (req, res) => {
  try {
    const stripe = getStripe();
    const adminDb = getAdminDb();
    if (!stripe || !adminDb) {
      return sendSafeError(res, 503, "Billing portal unavailable", void 0, req.requestId);
    }
    const user = req.authUser;
    const userSnap = await adminDb.collection("users").doc(user.uid).get();
    const customerId = userSnap.exists ? userSnap.data()?.stripeCustomerId : null;
    if (!customerId) {
      return sendSafeError(res, 400, "No active Stripe billing profile found for your account.", void 0, req.requestId);
    }
    const appOrigin = resolveSafeAppOrigin(req);
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${appOrigin}/`
    });
    return res.json({ url: portalSession.url });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to open billing portal", err, req.requestId);
  }
});
async function handleStripeWebhook(req, res) {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const adminDb = getAdminDb();
  if (!stripe || !webhookSecret || !adminDb) {
    return res.status(503).json({ error: "Stripe webhook handler not configured" });
  }
  const sig = req.headers["stripe-signature"];
  if (typeof sig !== "string" || !sig) {
    return res.status(400).json({ error: "Missing Stripe signature header" });
  }
  let event;
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    console.warn("[Stripe Webhook] Signature verification failed:", err.message);
    return res.status(400).json({ error: "Invalid webhook signature" });
  }
  const eventRef = adminDb.collection("webhook_events").doc(event.id);
  let alreadyProcessed = false;
  try {
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(eventRef);
      if (snap.exists) {
        alreadyProcessed = true;
        return;
      }
      tx.set(eventRef, {
        eventId: event.id,
        type: event.type,
        livemode: event.livemode,
        processedAt: FieldValue.serverTimestamp()
      });
    });
  } catch (err) {
    console.error("[Stripe Webhook] Idempotency lock failed:", err.message);
    return res.status(500).json({ error: "Webhook state persistence error" });
  }
  if (alreadyProcessed) {
    return res.json({ received: true, duplicate: true });
  }
  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        const uid = session.metadata?.uid || session.client_reference_id;
        const planId = session.metadata?.planId === "enterprise" ? "enterprise" : "pro";
        if (uid && session.payment_status === "paid") {
          await adminDb.collection("users").doc(uid).set(
            {
              plan: planId,
              billingStatus: "active",
              stripeCustomerId: typeof session.customer === "string" ? session.customer : null,
              stripeSubscriptionId: typeof session.subscription === "string" ? session.subscription : null,
              updatedAt: FieldValue.serverTimestamp()
            },
            { merge: true }
          );
          await adminDb.collection("billing_records").add({
            uid,
            eventId: event.id,
            type: "subscription_activated",
            plan: planId,
            amountTotal: session.amount_total,
            currency: session.currency,
            livemode: event.livemode,
            createdAt: FieldValue.serverTimestamp()
          });
          await writeAuditLog({
            actorUid: "stripe_webhook",
            action: "billing.subscription_activated",
            targetUid: uid,
            details: { planId, eventId: event.id }
          });
        }
        break;
      }
      case "invoice.payment_succeeded": {
        const invoice = event.data.object;
        const customerId = typeof invoice.customer === "string" ? invoice.customer : null;
        if (customerId) {
          const snap = await adminDb.collection("users").where("stripeCustomerId", "==", customerId).limit(1).get();
          if (!snap.empty) {
            const userDoc = snap.docs[0];
            await userDoc.ref.update({
              billingStatus: "active",
              updatedAt: FieldValue.serverTimestamp()
            });
          }
        }
        break;
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object;
        const customerId = typeof invoice.customer === "string" ? invoice.customer : null;
        if (customerId) {
          const snap = await adminDb.collection("users").where("stripeCustomerId", "==", customerId).limit(1).get();
          if (!snap.empty) {
            const userDoc = snap.docs[0];
            await userDoc.ref.update({
              billingStatus: "past_due",
              updatedAt: FieldValue.serverTimestamp()
            });
            await adminDb.collection("billing_records").add({
              uid: userDoc.id,
              eventId: event.id,
              type: "payment_failed",
              amountDue: invoice.amount_due,
              currency: invoice.currency,
              createdAt: FieldValue.serverTimestamp()
            });
          }
        }
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        const uid = sub.metadata?.uid;
        if (uid) {
          await adminDb.collection("users").doc(uid).update({
            plan: "free",
            billingStatus: "canceled",
            updatedAt: FieldValue.serverTimestamp()
          });
          await writeAuditLog({
            actorUid: "stripe_webhook",
            action: "billing.subscription_canceled",
            targetUid: uid,
            details: { eventId: event.id }
          });
        }
        break;
      }
      case "charge.refunded": {
        const charge = event.data.object;
        const customerId = typeof charge.customer === "string" ? charge.customer : null;
        if (customerId && charge.refunded) {
          const snap = await adminDb.collection("users").where("stripeCustomerId", "==", customerId).limit(1).get();
          if (!snap.empty) {
            const userDoc = snap.docs[0];
            await userDoc.ref.update({
              plan: "free",
              billingStatus: "refunded",
              updatedAt: FieldValue.serverTimestamp()
            });
            await adminDb.collection("billing_records").add({
              uid: userDoc.id,
              eventId: event.id,
              type: "charge_refunded",
              amountRefunded: charge.amount_refunded,
              currency: charge.currency,
              createdAt: FieldValue.serverTimestamp()
            });
          }
        }
        break;
      }
      default:
        break;
    }
    return res.json({ received: true });
  } catch (err) {
    console.error("[Stripe Webhook] Handler error:", err.message);
    return res.status(500).json({ error: "Webhook processing error" });
  }
}
var stripeRawBodyMiddleware = express.raw({ type: "application/json" });

// api/_lib/admin.ts
import { Router as Router3 } from "express";
import { z as z3 } from "zod";
var PRIMARY_SUPER_ADMIN_EMAIL = "vicky.vignesh1020@gmail.com";
var RoleBodySchema = z3.object({
  role: z3.enum(["admin", "user"])
});
var StatusBodySchema = z3.object({
  status: z3.enum(["active", "blocked"])
});
var PlanBodySchema = z3.object({
  plan: z3.enum(["free", "pro", "enterprise"])
});
var InviteBodySchema = z3.object({
  email: z3.string().email().max(254),
  role: z3.enum(["admin", "user"]).default("user")
});
var adminRouter = Router3();
var authBootstrapRouter = Router3();
authBootstrapRouter.post("/bootstrap", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    if (!adminAuth || !adminDb) {
      return sendSafeError(res, 503, "Auth service unavailable", void 0, req.requestId);
    }
    const userRef = adminDb.collection("users").doc(user.uid);
    const snap = await userRef.get();
    let assignedRole = snap.exists && snap.data()?.role === "admin" ? "admin" : "user";
    if (user.emailVerified && isBootstrapSuperAdminEmail(user.email)) {
      assignedRole = "admin";
    } else if (user.emailVerified && user.email) {
      const invSnap = await adminDb.collection("invitations").where("status", "==", "pending").get();
      for (const doc of invSnap.docs) {
        const data = doc.data();
        if (typeof data.email === "string" && data.email.toLowerCase() === user.email.toLowerCase()) {
          if (data.role === "admin") {
            assignedRole = "admin";
          }
          await doc.ref.update({
            status: "accepted",
            acceptedAt: FieldValue.serverTimestamp(),
            acceptedByUid: user.uid
          });
          await writeAuditLog({
            actorUid: user.uid,
            actorEmail: user.email,
            action: "invitation.accepted",
            targetUid: user.uid,
            details: { invitationId: doc.id, role: data.role },
            ip: req.ip || null
          });
        }
      }
    }
    const fbUser = await adminAuth.getUser(user.uid);
    const currentClaims = fbUser.customClaims || {};
    if (Boolean(currentClaims.admin) !== (assignedRole === "admin")) {
      await adminAuth.setCustomUserClaims(user.uid, {
        ...currentClaims,
        admin: assignedRole === "admin"
      });
    }
    if (snap.exists && snap.data()?.role !== assignedRole) {
      await userRef.update({
        role: assignedRole,
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    return res.json({ role: assignedRole, emailVerified: user.emailVerified });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to synchronize account permissions", err, req.requestId);
  }
});
adminRouter.use(requireAuth, requireAdmin(3600));
adminRouter.get("/users", async (req, res) => {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) {
      return sendSafeError(res, 503, "Database unavailable", void 0, req.requestId);
    }
    const snap = await adminDb.collection("users").limit(200).get();
    const users = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        uid: d.uid || doc.id,
        email: d.email || null,
        phoneNumber: d.phoneNumber || null,
        displayName: d.displayName || null,
        photoURL: d.photoURL || null,
        role: d.role || "user",
        plan: d.plan || "free",
        status: d.status || "active",
        createdAt: d.createdAt || null,
        lastLogin: d.lastLogin || null
      };
    });
    return res.json({ users });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to list users", err, req.requestId);
  }
});
adminRouter.post("/users/:uid/role", async (req, res) => {
  try {
    const parsed = RoleBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid role parameter", void 0, req.requestId);
    }
    const targetUid = String(req.params.uid || "").trim();
    if (!targetUid) {
      return sendSafeError(res, 400, "Target user ID required", void 0, req.requestId);
    }
    if (targetUid === req.authUser.uid) {
      return sendSafeError(res, 400, "You cannot change your own role.", void 0, req.requestId);
    }
    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb || !adminAuth) {
      return sendSafeError(res, 503, "Admin services unavailable", void 0, req.requestId);
    }
    const targetRef = adminDb.collection("users").doc(targetUid);
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) {
      return sendSafeError(res, 404, "Target user not found", void 0, req.requestId);
    }
    const targetEmail = (targetSnap.data()?.email || "").toLowerCase();
    if (targetEmail === PRIMARY_SUPER_ADMIN_EMAIL && req.authUser.email?.toLowerCase() !== PRIMARY_SUPER_ADMIN_EMAIL) {
      return sendSafeError(res, 403, "Cannot modify primary super-administrator role", void 0, req.requestId);
    }
    await targetRef.update({
      role: parsed.data.role,
      updatedAt: FieldValue.serverTimestamp()
    });
    const fbTarget = await adminAuth.getUser(targetUid);
    await adminAuth.setCustomUserClaims(targetUid, {
      ...fbTarget.customClaims || {},
      admin: parsed.data.role === "admin"
    });
    await writeAuditLog({
      actorUid: req.authUser.uid,
      actorEmail: req.authUser.email,
      action: "admin.role_changed",
      targetUid,
      details: { newRole: parsed.data.role, targetEmail },
      ip: req.ip || null
    });
    return res.json({ success: true, uid: targetUid, role: parsed.data.role });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to update user role", err, req.requestId);
  }
});
adminRouter.post("/users/:uid/status", async (req, res) => {
  try {
    const parsed = StatusBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid status parameter", void 0, req.requestId);
    }
    const targetUid = String(req.params.uid || "").trim();
    if (!targetUid || targetUid === req.authUser.uid) {
      return sendSafeError(res, 400, "Invalid target user", void 0, req.requestId);
    }
    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb || !adminAuth) {
      return sendSafeError(res, 503, "Admin services unavailable", void 0, req.requestId);
    }
    const targetRef = adminDb.collection("users").doc(targetUid);
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) {
      return sendSafeError(res, 404, "Target user not found", void 0, req.requestId);
    }
    const targetEmail = (targetSnap.data()?.email || "").toLowerCase();
    if (targetEmail === PRIMARY_SUPER_ADMIN_EMAIL) {
      return sendSafeError(res, 403, "Primary super-administrator cannot be blocked", void 0, req.requestId);
    }
    await targetRef.update({
      status: parsed.data.status,
      updatedAt: FieldValue.serverTimestamp()
    });
    await adminAuth.updateUser(targetUid, { disabled: parsed.data.status === "blocked" });
    if (parsed.data.status === "blocked") {
      await adminAuth.revokeRefreshTokens(targetUid);
    }
    await writeAuditLog({
      actorUid: req.authUser.uid,
      actorEmail: req.authUser.email,
      action: "admin.status_changed",
      targetUid,
      details: { newStatus: parsed.data.status, targetEmail },
      ip: req.ip || null
    });
    return res.json({ success: true, uid: targetUid, status: parsed.data.status });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to update user status", err, req.requestId);
  }
});
adminRouter.post("/users/:uid/plan", async (req, res) => {
  try {
    const parsed = PlanBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid plan parameter", void 0, req.requestId);
    }
    const targetUid = String(req.params.uid || "").trim();
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, "Database unavailable", void 0, req.requestId);
    const targetRef = adminDb.collection("users").doc(targetUid);
    const snap = await targetRef.get();
    if (!snap.exists) return sendSafeError(res, 404, "Target user not found", void 0, req.requestId);
    await targetRef.update({
      plan: parsed.data.plan,
      updatedAt: FieldValue.serverTimestamp()
    });
    await writeAuditLog({
      actorUid: req.authUser.uid,
      actorEmail: req.authUser.email,
      action: "admin.plan_changed",
      targetUid,
      details: { newPlan: parsed.data.plan },
      ip: req.ip || null
    });
    return res.json({ success: true, uid: targetUid, plan: parsed.data.plan });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to update user plan", err, req.requestId);
  }
});
adminRouter.delete("/users/:uid", async (req, res) => {
  try {
    const targetUid = String(req.params.uid || "").trim();
    if (!targetUid || targetUid === req.authUser.uid) {
      return sendSafeError(res, 400, "Cannot delete active administrator account", void 0, req.requestId);
    }
    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb || !adminAuth) {
      return sendSafeError(res, 503, "Admin services unavailable", void 0, req.requestId);
    }
    const targetRef = adminDb.collection("users").doc(targetUid);
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) {
      return sendSafeError(res, 404, "Target user not found", void 0, req.requestId);
    }
    const targetEmail = (targetSnap.data()?.email || "").toLowerCase();
    if (targetEmail === PRIMARY_SUPER_ADMIN_EMAIL) {
      return sendSafeError(res, 403, "Primary super-administrator cannot be deleted", void 0, req.requestId);
    }
    await targetRef.delete();
    await adminAuth.deleteUser(targetUid).catch(() => {
    });
    await writeAuditLog({
      actorUid: req.authUser.uid,
      actorEmail: req.authUser.email,
      action: "admin.user_deleted",
      targetUid,
      details: { targetEmail },
      ip: req.ip || null
    });
    return res.json({ success: true, uid: targetUid });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to delete user", err, req.requestId);
  }
});
adminRouter.get("/invitations", async (req, res) => {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, "Database unavailable", void 0, req.requestId);
    const snap = await adminDb.collection("invitations").orderBy("createdAt", "desc").limit(100).get();
    const invitations = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return res.json({ invitations });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to fetch invitations", err, req.requestId);
  }
});
adminRouter.post("/invitations", async (req, res) => {
  try {
    const parsed = InviteBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Valid email and role required", void 0, req.requestId);
    }
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, "Database unavailable", void 0, req.requestId);
    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const docRef = await adminDb.collection("invitations").add({
      email: normalizedEmail,
      role: parsed.data.role,
      status: "pending",
      invitedBy: req.authUser.email || req.authUser.uid,
      createdAt: FieldValue.serverTimestamp()
    });
    await writeAuditLog({
      actorUid: req.authUser.uid,
      actorEmail: req.authUser.email,
      action: "admin.invitation_created",
      details: { invitationId: docRef.id, email: normalizedEmail, role: parsed.data.role },
      ip: req.ip || null
    });
    return res.json({ success: true, id: docRef.id, email: normalizedEmail, role: parsed.data.role });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to create invitation", err, req.requestId);
  }
});
adminRouter.delete("/invitations/:id", async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, "Database unavailable", void 0, req.requestId);
    await adminDb.collection("invitations").doc(id).delete();
    await writeAuditLog({
      actorUid: req.authUser.uid,
      actorEmail: req.authUser.email,
      action: "admin.invitation_deleted",
      details: { invitationId: id },
      ip: req.ip || null
    });
    return res.json({ success: true });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to delete invitation", err, req.requestId);
  }
});
adminRouter.get("/audit-logs", async (req, res) => {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, "Database unavailable", void 0, req.requestId);
    const snap = await adminDb.collection("audit_logs").orderBy("createdAt", "desc").limit(100).get();
    const logs = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return res.json({ logs });
  } catch (err) {
    return sendSafeError(res, 500, "Failed to fetch audit logs", err, req.requestId);
  }
});

// api/_lib/branding.ts
var BACKEND_BRANDING = {
  appName: process.env.BRAND_APP_NAME || "VirtuStudio Enterprise",
  appShortName: process.env.BRAND_SHORT_NAME || "VirtuStudio",
  companyName: process.env.BRAND_COMPANY_NAME || "VirtuStudio Technologies",
  version: "2.1.0-enterprise",
  engines: {
    coreGpu: "Studio Core Engine (Dedicated Local GPU)",
    coreGpuHighPrecision: "Studio Core Engine (Dedicated High-Precision GPU)",
    coreGpuUpscaled: (mult) => `Studio Core Engine + Ultra-HD Precision Upscaler (${mult}x)`,
    standaloneUpscale: (mult) => `Ultra-HD Neural Precision Upscaler (${mult}x)`,
    videoEngine: "Cinematic Runway Video Engine (Dedicated Studio GPU)",
    cloudApi: "Enterprise Cloud Intelligence API"
  },
  models: [
    "Fashion Synthesis Engine (v2.1 High-Precision)",
    "Ultra-HD Neural Precision Upscaler (Multi-Tiled 8K)",
    "Cinematic Runway Video Engine (Cinematic 14B)",
    "Rapid Concept Studio Engine (Base Pipeline)"
  ]
};

// api/_lib/cloudApp.ts
function createCloudApp(options = {}) {
  const app = express2();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(attachRequestId);
  app.use(
    helmet({
      frameguard: { action: "deny" },
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: false
      // Enforced at edge / vercel.json for SPA + Firebase + MediaPipe WASM
    })
  );
  app.use(strictCorsMiddleware);
  app.post("/api/billing/webhook", stripeRawBodyMiddleware, handleStripeWebhook);
  app.use(express2.json({ limit: "25mb" }));
  app.use("/api", globalApiRateLimiter);
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: BACKEND_BRANDING.appName,
      version: BACKEND_BRANDING.version,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.use("/api/auth", authBootstrapRouter);
  app.use("/api/billing", billingRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/gemini", geminiRouter);
  app.use("/api/cloud", geminiRouter);
  if (options.includeCloudFallbacks) {
    app.get("/api/comfy/stats", (_req, res) => {
      res.json({
        connected: false,
        cloudOnly: true,
        gpuName: "Cloud API Runtime",
        vramTotalGB: 0,
        vramFreeGB: 0,
        vramUsedGB: 0,
        vramPercent: 0,
        systemRamTotalGB: 0,
        systemRamFreeGB: 0,
        comfyVersion: "Cloud",
        queueRemaining: 0,
        models: BACKEND_BRANDING.models
      });
    });
    app.get("/api/storage/history", (_req, res) => {
      res.json([]);
    });
  }
  return app;
}
export {
  createCloudApp
};
