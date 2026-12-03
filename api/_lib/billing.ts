import express, { Router, Request, Response } from 'express';
import Stripe from 'stripe';
import { z } from 'zod';
import {
  AuthedRequest,
  FieldValue,
  getAdminDb,
  getAllowedOrigins,
  requireAuth,
  sendSafeError,
  writeAuditLog,
} from './security.js';

let stripeInstance: Stripe | null = null;

function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !key.trim()) return null;
  if (!stripeInstance) {
    stripeInstance = new Stripe(key.trim());
  }
  return stripeInstance;
}

const CheckoutSchema = z.object({
  planId: z.enum(['pro', 'enterprise']),
});

function getServerPriceId(planId: 'pro' | 'enterprise'): string | null {
  if (planId === 'pro') {
    return process.env.STRIPE_PRICE_ID_PRO || null;
  }
  if (planId === 'enterprise') {
    return process.env.STRIPE_PRICE_ID_ENTERPRISE || null;
  }
  return null;
}

function resolveSafeAppOrigin(req: Request): string {
  const origin = req.headers.origin;
  const allowed = getAllowedOrigins();
  if (origin && allowed.includes(origin)) {
    return origin;
  }
  return process.env.PUBLIC_APP_URL || 'https://vp-ai.vickylive.com';
}

export const billingRouter = Router();

/**
 * Authenticated user billing & quota status (authoritative from Firestore Admin SDK)
 */
billingRouter.get('/status', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const adminDb = getAdminDb();
    if (!adminDb) {
      return sendSafeError(res, 503, 'Billing database unavailable', undefined, req.requestId);
    }

    const userSnap = await adminDb.collection('users').doc(user.uid).get();
    const userData = userSnap.exists ? userSnap.data() || {} : {};

    const monthKey = new Date().toISOString().slice(0, 7);
    const quotaSnap = await adminDb.collection('usage_quotas').doc(`${user.uid}_${monthKey}`).get();
    const quotaData = quotaSnap.exists ? quotaSnap.data() || {} : {};

    return res.json({
      plan: user.plan,
      billingStatus: userData.billingStatus || 'active',
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID_PRO),
      usage: {
        month: monthKey,
        count: Number(quotaData.count || 0),
        limit:
          user.plan === 'enterprise'
            ? Number(process.env.ENTERPRISE_MONTHLY_AI_LIMIT) || 10000
            : user.plan === 'pro'
            ? Number(process.env.PRO_MONTHLY_AI_LIMIT) || 1000
            : Number(process.env.FREE_MONTHLY_AI_LIMIT) || 15,
      },
    });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to load billing status', err, req.requestId);
  }
});

/**
 * Creates a server-verified Stripe Checkout Session (Sandbox/Test or Live via env)
 * Never trusts client-provided prices or plan amounts.
 */
billingRouter.post('/create-checkout-session', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const stripe = getStripe();
    if (!stripe) {
      return sendSafeError(
        res,
        503,
        'Online card checkout is not configured yet. Please configure STRIPE_SECRET_KEY in server environment variables.',
        'Missing STRIPE_SECRET_KEY',
        req.requestId
      );
    }

    const parsed = CheckoutSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, 'Invalid subscription plan selected', undefined, req.requestId);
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

    const user = req.authUser!;
    const adminDb = getAdminDb();
    if (!adminDb) {
      return sendSafeError(res, 503, 'Database unavailable', undefined, req.requestId);
    }

    const userRef = adminDb.collection('users').doc(user.uid);
    const userSnap = await userRef.get();
    const existingCustomerId = userSnap.exists ? userSnap.data()?.stripeCustomerId : undefined;

    const appOrigin = resolveSafeAppOrigin(req);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      ...(existingCustomerId
        ? { customer: existingCustomerId }
        : user.email
        ? { customer_email: user.email }
        : {}),
      client_reference_id: user.uid,
      metadata: {
        uid: user.uid,
        planId,
      },
      subscription_data: {
        metadata: {
          uid: user.uid,
          planId,
        },
      },
      allow_promotion_codes: false,
      success_url: `${appOrigin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appOrigin}/?checkout=cancelled`,
    });

    await writeAuditLog({
      actorUid: user.uid,
      actorEmail: user.email,
      action: 'billing.checkout_created',
      targetUid: user.uid,
      details: { planId, sessionId: session.id, livemode: session.livemode },
      ip: req.ip || null,
    });

    return res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to create secure checkout session', err, req.requestId);
  }
});

/**
 * Stripe Billing Portal for managing subscriptions/cancellations
 */
billingRouter.post('/create-portal-session', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const stripe = getStripe();
    const adminDb = getAdminDb();
    if (!stripe || !adminDb) {
      return sendSafeError(res, 503, 'Billing portal unavailable', undefined, req.requestId);
    }

    const user = req.authUser!;
    const userSnap = await adminDb.collection('users').doc(user.uid).get();
    const customerId = userSnap.exists ? userSnap.data()?.stripeCustomerId : null;
    if (!customerId) {
      return sendSafeError(res, 400, 'No active Stripe billing profile found for your account.', undefined, req.requestId);
    }

    const appOrigin = resolveSafeAppOrigin(req);
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${appOrigin}/`,
    });

    return res.json({ url: portalSession.url });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to open billing portal', err, req.requestId);
  }
});

/**
 * Server-verified Stripe Webhook handler.
 * MUST receive raw Buffer body before express.json() parses it.
 */
export async function handleStripeWebhook(req: Request, res: Response) {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const adminDb = getAdminDb();

  if (!stripe || !webhookSecret || !adminDb) {
    return res.status(503).json({ error: 'Stripe webhook handler not configured' });
  }

  const sig = req.headers['stripe-signature'];
  if (typeof sig !== 'string' || !sig) {
    return res.status(400).json({ error: 'Missing Stripe signature header' });
  }

  let event: Stripe.Event;
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err: any) {
    console.warn('[Stripe Webhook] Signature verification failed:', err.message);
    return res.status(400).json({ error: 'Invalid webhook signature' });
  }

  // Strict Idempotency Check via Firestore transaction
  const eventRef = adminDb.collection('webhook_events').doc(event.id);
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
        processedAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (err) {
    console.error('[Stripe Webhook] Idempotency lock failed:', (err as Error).message);
    return res.status(500).json({ error: 'Webhook state persistence error' });
  }

  if (alreadyProcessed) {
    return res.json({ received: true, duplicate: true });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const uid = session.metadata?.uid || session.client_reference_id;
        const planId = session.metadata?.planId === 'enterprise' ? 'enterprise' : 'pro';

        if (uid && session.payment_status === 'paid') {
          await adminDb.collection('users').doc(uid).set(
            {
              plan: planId,
              billingStatus: 'active',
              stripeCustomerId: typeof session.customer === 'string' ? session.customer : null,
              stripeSubscriptionId: typeof session.subscription === 'string' ? session.subscription : null,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );

          await adminDb.collection('billing_records').add({
            uid,
            eventId: event.id,
            type: 'subscription_activated',
            plan: planId,
            amountTotal: session.amount_total,
            currency: session.currency,
            livemode: event.livemode,
            createdAt: FieldValue.serverTimestamp(),
          });

          await writeAuditLog({
            actorUid: 'stripe_webhook',
            action: 'billing.subscription_activated',
            targetUid: uid,
            details: { planId, eventId: event.id },
          });
        }
        break;
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = typeof invoice.customer === 'string' ? invoice.customer : null;
        if (customerId) {
          const snap = await adminDb
            .collection('users')
            .where('stripeCustomerId', '==', customerId)
            .limit(1)
            .get();
          if (!snap.empty) {
            const userDoc = snap.docs[0];
            await userDoc.ref.update({
              billingStatus: 'active',
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
        }
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = typeof invoice.customer === 'string' ? invoice.customer : null;
        if (customerId) {
          const snap = await adminDb
            .collection('users')
            .where('stripeCustomerId', '==', customerId)
            .limit(1)
            .get();
          if (!snap.empty) {
            const userDoc = snap.docs[0];
            await userDoc.ref.update({
              billingStatus: 'past_due',
              updatedAt: FieldValue.serverTimestamp(),
            });
            await adminDb.collection('billing_records').add({
              uid: userDoc.id,
              eventId: event.id,
              type: 'payment_failed',
              amountDue: invoice.amount_due,
              currency: invoice.currency,
              createdAt: FieldValue.serverTimestamp(),
            });
          }
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const uid = sub.metadata?.uid;
        if (uid) {
          await adminDb.collection('users').doc(uid).update({
            plan: 'free',
            billingStatus: 'canceled',
            updatedAt: FieldValue.serverTimestamp(),
          });
          await writeAuditLog({
            actorUid: 'stripe_webhook',
            action: 'billing.subscription_canceled',
            targetUid: uid,
            details: { eventId: event.id },
          });
        }
        break;
      }

      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        const customerId = typeof charge.customer === 'string' ? charge.customer : null;
        if (customerId && charge.refunded) {
          const snap = await adminDb
            .collection('users')
            .where('stripeCustomerId', '==', customerId)
            .limit(1)
            .get();
          if (!snap.empty) {
            const userDoc = snap.docs[0];
            await userDoc.ref.update({
              plan: 'free',
              billingStatus: 'refunded',
              updatedAt: FieldValue.serverTimestamp(),
            });
            await adminDb.collection('billing_records').add({
              uid: userDoc.id,
              eventId: event.id,
              type: 'charge_refunded',
              amountRefunded: charge.amount_refunded,
              currency: charge.currency,
              createdAt: FieldValue.serverTimestamp(),
            });
          }
        }
        break;
      }

      default:
        break;
    }

    return res.json({ received: true });
  } catch (err: any) {
    console.error('[Stripe Webhook] Handler error:', err.message);
    return res.status(500).json({ error: 'Webhook processing error' });
  }
}

export const stripeRawBodyMiddleware = express.raw({ type: 'application/json' });
