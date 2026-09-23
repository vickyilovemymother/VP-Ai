# VP-Ai — Firebase Setup & Production Configuration Guide

This document outlines the architecture, configuration, security rules, and production deployment checklist for Firebase on **VP-Ai**.

---

## 1. Firebase Project Overview

- **Project ID:** `vp-ai-vickylive`
- **Application Name:** VP-Ai (Virtual Photoshoot)
- **Production URL:** `https://vp-ai.vickylive.com/`
- **Default Auth Domain:** `vp-ai-vickylive.firebaseapp.com`
- **Default Storage Bucket:** `vp-ai-vickylive.firebasestorage.app`
- **Default Firestore Database:** `(default)`

---

## 2. Environment Variables Setup

Configure the client environment variables in your deployment environment (or local `.env`):

```bash
# Firebase Client Configuration
VITE_FIREBASE_API_KEY=AIzaSy...
VITE_FIREBASE_AUTH_DOMAIN=vp-ai-vickylive.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=vp-ai-vickylive
VITE_FIREBASE_STORAGE_BUCKET=vp-ai-vickylive.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=1:...:web:...
VITE_FIREBASE_DATABASE_ID=(default)

# Local Proxy Tunnel (Cloudflare tunnel for PC Mode on port 3001)
VITE_LOCAL_PROXY_URL=https://refinance-hunt-kit-lucas.trycloudflare.com
VITE_LOCAL_PROXY_KEY=
```

> **Note:** The app provides a safe fallback to `firebase-applet-config.json` when environment variables are not yet injected in the build environment.

---

## 3. Authentication Providers Setup (Firebase Console)

Navigate to **Firebase Console > Authentication > Sign-in method**:

### A. Google Sign-In
1. Click **Add new provider** > **Google**.
2. Toggle **Enable**.
3. Set the support email (e.g. `vicky.vignesh1020@gmail.com`).
4. Click **Save**.

### B. Email / Password
1. Click **Add new provider** > **Email/Password**.
2. Toggle **Enable** for **Email/Password**.
3. Keep *Email link (passwordless sign-in)* optional unless requested.
4. Click **Save**.

### C. Phone (Mobile OTP) Authentication
1. Click **Add new provider** > **Phone**.
2. Toggle **Enable**.
3. **Phone numbers for testing (Recommended for development & testing):**
   - Expand *Phone numbers for testing*.
   - Add test phone number: `+1 555-010-9999` with Verification Code: `123456`.
   - Add your personal test number and predefined 6-digit code.
   - *Why?* Test numbers bypass SMS gateway costs and carrier filtering during testing.
4. Click **Save**.

### D. Apple Sign-In (Optional)
1. Click **Add new provider** > **Apple**.
2. Configure Apple Services ID, Team ID, Key ID, and Private Key.
3. Save.

---

## 4. Authorized Domains

Navigate to **Firebase Console > Authentication > Settings > Authorized domains** and ensure the following domains are added:

1. `localhost`
2. `127.0.0.1`
3. `vp-ai.vickylive.com`
4. `vp-ai-vickylive.firebaseapp.com`
5. `vp-ai-vickylive.web.app`

*(If hosting on an AI Studio or Cloudflare tunnel domain, add that host to the authorized domains list as well).*

---

## 5. Firestore Database & Security Rules

### A. Collections Schema

| Collection | Document ID | Description | Permissions |
| :--- | :--- | :--- | :--- |
| `users` | `{userId}` (Auth UID) | User profile, role, subscription plan, timestamps | Owner read/update, Admin full |
| `projects` | `{projectId}` | Fashion photoshoot projects | Owner read/write, Admin full |
| `models` | `{modelId}` | Generated AI model catalog | Authenticated users |
| `poses` | `{poseId}` | Model pose variations | Authenticated users |
| `videos` | `{videoId}` | Generated cinematic fashion videos | Owner read/write, Admin full |
| `invitations` | `{invitationId}` | Team invitations & RBAC | Admin manage, Recipient read/update |

### B. Security Rules Status
- Hardened rules are located in `/firestore.rules`.
- Deployed directly to Firebase project `vp-ai-vickylive`.
- Validates user payload schema, timestamp immutability, role integrity, and rejects wildcard writes.

---

## 6. Architecture & Code Structure

- **Firebase Singleton:** `src/lib/firebase.ts` (centralized initialization, Auth persistence, Firestore long-polling).
- **Auth Service:** `src/services/authService.ts` (Google, Apple, Email/Password, Password Reset, Firestore user syncing, and user-friendly error formatting).
- **Auth Context & Hook:** `src/context/AuthContext.tsx` (`useAuth()` provides `user`, `userProfile`, `loading`, `signInWithGoogle`, `signInWithEmail`, `signUpWithEmail`, `signOut`, `sendPasswordReset`).
- **Auth UI:** `src/components/AuthModal.tsx` (all-in-one responsive UI supporting Google, Apple, Email Sign In, Account Registration, Forgot Password, and Mobile Phone OTP).
- **Public & Protected Routing:**
  - **Public:** Landing page, product overview, how-to-use, privacy policy, and PC mode setup guide.
  - **Protected:** Studio Workspace (Stage 1 Model Gen, Stage 2 Photoshoot, Stage 3 Pose Pack, Stage 4 Video), Designer Panel, Virtual Try-On, Project Management, and Admin Panel. Unauthenticated actions automatically invoke `AuthModal`.

---

## 7. Verification Checklist

- [x] Firebase SDK modular integration (`src/lib/firebase.ts`)
- [x] Environment variable fallback strategy
- [x] Google Sign-In with popup
- [x] Email + Password Sign-In
- [x] Email + Password Account Registration with password verification
- [x] Password Reset Email flow
- [x] Mobile Phone OTP login with international country codes and countdown timer
- [x] User Profile creation and synchronization in Firestore (`users/{uid}`)
- [x] Super-admin auto-promotion (`vicky.vignesh1020@gmail.com`, `vigneshwaranp@avataar.ai`)
- [x] Hardened Firestore security rules deployed
- [x] TypeScript build compiled cleanly with 0 errors
- [x] Favicon and browser tab configured with `LogoVickyLive.png`
