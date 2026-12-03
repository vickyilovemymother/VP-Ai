import { Router, Response } from 'express';
import { z } from 'zod';
import {
  AuthedRequest,
  FieldValue,
  getAdminAuth,
  getAdminDb,
  isBootstrapSuperAdminEmail,
  requireAdmin,
  requireAuth,
  sendSafeError,
  writeAuditLog,
} from './security.js';

const PRIMARY_SUPER_ADMIN_EMAIL = 'vicky.vignesh1020@gmail.com';

const RoleBodySchema = z.object({
  role: z.enum(['admin', 'user']),
});

const StatusBodySchema = z.object({
  status: z.enum(['active', 'blocked']),
});

const PlanBodySchema = z.object({
  plan: z.enum(['free', 'pro', 'enterprise']),
});

const InviteBodySchema = z.object({
  email: z.string().email().max(254),
  role: z.enum(['admin', 'user']).default('user'),
});

export const adminRouter = Router();

/**
 * Bootstrap verified super-admin claims or accept pending verified email invitations via Admin SDK.
 * Replaces unsafe client-side privilege promotion.
 */
export const authBootstrapRouter = Router();

authBootstrapRouter.post('/bootstrap', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    if (!adminAuth || !adminDb) {
      return sendSafeError(res, 503, 'Auth service unavailable', undefined, req.requestId);
    }

    const userRef = adminDb.collection('users').doc(user.uid);
    const snap = await userRef.get();
    let assignedRole: 'admin' | 'user' = snap.exists && snap.data()?.role === 'admin' ? 'admin' : 'user';

    // 1. Server-verified super-admin claim bootstrap
    if (user.emailVerified && isBootstrapSuperAdminEmail(user.email)) {
      assignedRole = 'admin';
    } else if (user.emailVerified && user.email) {
      // 2. Check pending invitation matching verified email (case-insensitive)
      const invSnap = await adminDb
        .collection('invitations')
        .where('status', '==', 'pending')
        .get();

      for (const doc of invSnap.docs) {
        const data = doc.data();
        if (typeof data.email === 'string' && data.email.toLowerCase() === user.email.toLowerCase()) {
          if (data.role === 'admin') {
            assignedRole = 'admin';
          }
          await doc.ref.update({
            status: 'accepted',
            acceptedAt: FieldValue.serverTimestamp(),
            acceptedByUid: user.uid,
          });
          await writeAuditLog({
            actorUid: user.uid,
            actorEmail: user.email,
            action: 'invitation.accepted',
            targetUid: user.uid,
            details: { invitationId: doc.id, role: data.role },
            ip: req.ip || null,
          });
        }
      }
    }

    // Sync Custom Claim + Firestore role atomically via Admin SDK
    const fbUser = await adminAuth.getUser(user.uid);
    const currentClaims = fbUser.customClaims || {};
    if (Boolean(currentClaims.admin) !== (assignedRole === 'admin')) {
      await adminAuth.setCustomUserClaims(user.uid, {
        ...currentClaims,
        admin: assignedRole === 'admin',
      });
    }

    if (snap.exists && snap.data()?.role !== assignedRole) {
      await userRef.update({
        role: assignedRole,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return res.json({ role: assignedRole, emailVerified: user.emailVerified });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to synchronize account permissions', err, req.requestId);
  }
});

// All /api/admin/* endpoints strictly enforce server-side Admin + verified email + recent auth
adminRouter.use(requireAuth, requireAdmin(3600));

adminRouter.get('/users', async (req: AuthedRequest, res: Response) => {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) {
      return sendSafeError(res, 503, 'Database unavailable', undefined, req.requestId);
    }

    const snap = await adminDb.collection('users').limit(200).get();
    const users = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        uid: d.uid || doc.id,
        email: d.email || null,
        phoneNumber: d.phoneNumber || null,
        displayName: d.displayName || null,
        photoURL: d.photoURL || null,
        role: d.role || 'user',
        plan: d.plan || 'free',
        status: d.status || 'active',
        createdAt: d.createdAt || null,
        lastLogin: d.lastLogin || null,
      };
    });

    return res.json({ users });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to list users', err, req.requestId);
  }
});

adminRouter.post('/users/:uid/role', async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = RoleBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, 'Invalid role parameter', undefined, req.requestId);
    }

    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) {
      return sendSafeError(res, 400, 'Target user ID required', undefined, req.requestId);
    }

    if (targetUid === req.authUser!.uid) {
      return sendSafeError(res, 400, 'You cannot change your own role.', undefined, req.requestId);
    }

    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb || !adminAuth) {
      return sendSafeError(res, 503, 'Admin services unavailable', undefined, req.requestId);
    }

    const targetRef = adminDb.collection('users').doc(targetUid);
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) {
      return sendSafeError(res, 404, 'Target user not found', undefined, req.requestId);
    }

    const targetEmail = (targetSnap.data()?.email || '').toLowerCase();
    if (targetEmail === PRIMARY_SUPER_ADMIN_EMAIL && req.authUser!.email?.toLowerCase() !== PRIMARY_SUPER_ADMIN_EMAIL) {
      return sendSafeError(res, 403, 'Cannot modify primary super-administrator role', undefined, req.requestId);
    }

    await targetRef.update({
      role: parsed.data.role,
      updatedAt: FieldValue.serverTimestamp(),
    });

    const fbTarget = await adminAuth.getUser(targetUid);
    await adminAuth.setCustomUserClaims(targetUid, {
      ...(fbTarget.customClaims || {}),
      admin: parsed.data.role === 'admin',
    });

    await writeAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'admin.role_changed',
      targetUid,
      details: { newRole: parsed.data.role, targetEmail },
      ip: req.ip || null,
    });

    return res.json({ success: true, uid: targetUid, role: parsed.data.role });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to update user role', err, req.requestId);
  }
});

adminRouter.post('/users/:uid/status', async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = StatusBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, 'Invalid status parameter', undefined, req.requestId);
    }

    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid || targetUid === req.authUser!.uid) {
      return sendSafeError(res, 400, 'Invalid target user', undefined, req.requestId);
    }

    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb || !adminAuth) {
      return sendSafeError(res, 503, 'Admin services unavailable', undefined, req.requestId);
    }

    const targetRef = adminDb.collection('users').doc(targetUid);
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) {
      return sendSafeError(res, 404, 'Target user not found', undefined, req.requestId);
    }

    const targetEmail = (targetSnap.data()?.email || '').toLowerCase();
    if (targetEmail === PRIMARY_SUPER_ADMIN_EMAIL) {
      return sendSafeError(res, 403, 'Primary super-administrator cannot be blocked', undefined, req.requestId);
    }

    await targetRef.update({
      status: parsed.data.status,
      updatedAt: FieldValue.serverTimestamp(),
    });

    // Enforce account disable & immediate token revocation on Firebase Auth
    await adminAuth.updateUser(targetUid, { disabled: parsed.data.status === 'blocked' });
    if (parsed.data.status === 'blocked') {
      await adminAuth.revokeRefreshTokens(targetUid);
    }

    await writeAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'admin.status_changed',
      targetUid,
      details: { newStatus: parsed.data.status, targetEmail },
      ip: req.ip || null,
    });

    return res.json({ success: true, uid: targetUid, status: parsed.data.status });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to update user status', err, req.requestId);
  }
});

adminRouter.post('/users/:uid/plan', async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = PlanBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, 'Invalid plan parameter', undefined, req.requestId);
    }
    const targetUid = String(req.params.uid || '').trim();
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, 'Database unavailable', undefined, req.requestId);

    const targetRef = adminDb.collection('users').doc(targetUid);
    const snap = await targetRef.get();
    if (!snap.exists) return sendSafeError(res, 404, 'Target user not found', undefined, req.requestId);

    await targetRef.update({
      plan: parsed.data.plan,
      updatedAt: FieldValue.serverTimestamp(),
    });

    await writeAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'admin.plan_changed',
      targetUid,
      details: { newPlan: parsed.data.plan },
      ip: req.ip || null,
    });

    return res.json({ success: true, uid: targetUid, plan: parsed.data.plan });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to update user plan', err, req.requestId);
  }
});

adminRouter.delete('/users/:uid', async (req: AuthedRequest, res: Response) => {
  try {
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid || targetUid === req.authUser!.uid) {
      return sendSafeError(res, 400, 'Cannot delete active administrator account', undefined, req.requestId);
    }

    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb || !adminAuth) {
      return sendSafeError(res, 503, 'Admin services unavailable', undefined, req.requestId);
    }

    const targetRef = adminDb.collection('users').doc(targetUid);
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) {
      return sendSafeError(res, 404, 'Target user not found', undefined, req.requestId);
    }

    const targetEmail = (targetSnap.data()?.email || '').toLowerCase();
    if (targetEmail === PRIMARY_SUPER_ADMIN_EMAIL) {
      return sendSafeError(res, 403, 'Primary super-administrator cannot be deleted', undefined, req.requestId);
    }

    await targetRef.delete();
    await adminAuth.deleteUser(targetUid).catch(() => {});

    await writeAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'admin.user_deleted',
      targetUid,
      details: { targetEmail },
      ip: req.ip || null,
    });

    return res.json({ success: true, uid: targetUid });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to delete user', err, req.requestId);
  }
});

adminRouter.get('/invitations', async (req: AuthedRequest, res: Response) => {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, 'Database unavailable', undefined, req.requestId);

    const snap = await adminDb.collection('invitations').orderBy('createdAt', 'desc').limit(100).get();
    const invitations = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return res.json({ invitations });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to fetch invitations', err, req.requestId);
  }
});

adminRouter.post('/invitations', async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = InviteBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, 'Valid email and role required', undefined, req.requestId);
    }

    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, 'Database unavailable', undefined, req.requestId);

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const docRef = await adminDb.collection('invitations').add({
      email: normalizedEmail,
      role: parsed.data.role,
      status: 'pending',
      invitedBy: req.authUser!.email || req.authUser!.uid,
      createdAt: FieldValue.serverTimestamp(),
    });

    await writeAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'admin.invitation_created',
      details: { invitationId: docRef.id, email: normalizedEmail, role: parsed.data.role },
      ip: req.ip || null,
    });

    return res.json({ success: true, id: docRef.id, email: normalizedEmail, role: parsed.data.role });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to create invitation', err, req.requestId);
  }
});

adminRouter.delete('/invitations/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, 'Database unavailable', undefined, req.requestId);

    await adminDb.collection('invitations').doc(id).delete();

    await writeAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'admin.invitation_deleted',
      details: { invitationId: id },
      ip: req.ip || null,
    });

    return res.json({ success: true });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to delete invitation', err, req.requestId);
  }
});

adminRouter.get('/audit-logs', async (req: AuthedRequest, res: Response) => {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) return sendSafeError(res, 503, 'Database unavailable', undefined, req.requestId);

    const snap = await adminDb.collection('audit_logs').orderBy('createdAt', 'desc').limit(100).get();
    const logs = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return res.json({ logs });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to fetch audit logs', err, req.requestId);
  }
});
