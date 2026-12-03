import crypto from 'crypto';
import express, { Router } from 'express';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import Stripe from 'stripe';
import { z } from 'zod';
import { GoogleGenAI, Type } from '@google/genai';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAppCheck } from 'firebase-admin/app-check';

export default async function handler(_req: any, res: any) {
  let cloudStatus = 'pending';
  try {
    const m = await import('./_cloud.mjs');
    cloudStatus = `ok:${typeof m.createCloudApp}`;
  } catch (err: any) {
    cloudStatus = `${err?.code || err?.name || 'ERR'}:${String(err?.message || '').slice(0, 120)}`;
  }
  return res.status(200).json({
    ok: true,
    node: process.version,
    hasRouter: typeof Router,
    hasIpKeyGen: typeof ipKeyGenerator,
    hasAuth: typeof getAuth,
    hasDb: typeof getFirestore,
    hasFieldVal: typeof FieldValue,
    hasAppCheck: typeof getAppCheck,
    hasCrypto: typeof crypto.randomUUID,
    hasGenType: typeof Type,
    expressType: typeof express,
    helmetType: typeof helmet,
    rateLimitType: typeof rateLimit,
    stripeType: typeof Stripe,
    zodType: typeof z,
    genaiType: typeof GoogleGenAI,
    fbType: typeof initializeApp,
    cloudStatus,
  });
}
