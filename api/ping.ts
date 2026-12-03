import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import Stripe from 'stripe';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { initializeApp } from 'firebase-admin/app';

export default function handler(_req: any, res: any) {
  return res.status(200).json({
    ok: true,
    node: process.version,
    express: typeof express,
    helmet: typeof helmet,
    rateLimit: typeof rateLimit,
    stripe: typeof Stripe,
    zod: typeof z,
    genai: typeof GoogleGenAI,
    fbAdmin: typeof initializeApp,
  });
}
