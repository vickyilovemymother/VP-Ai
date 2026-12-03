import crypto from 'crypto';
import express, { Router } from 'express';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import Stripe from 'stripe';
import { z } from 'zod';
import { GoogleGenAI, Type } from '@google/genai';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export default function handler(_req: any, res: any) {
  return res.status(200).json({
    ok: true,
    node: process.version,
    hasAuth: typeof getAuth,
    hasRouter: typeof Router,
    hasIpKeyGen: typeof ipKeyGenerator,
    hasCrypto: typeof crypto.randomUUID,
    hasGenType: typeof Type,
    expressType: typeof express,
    helmetType: typeof helmet,
    rateLimitType: typeof rateLimit,
    stripeType: typeof Stripe,
    zodType: typeof z,
    genaiType: typeof GoogleGenAI,
    fbType: typeof initializeApp,
  });
}
