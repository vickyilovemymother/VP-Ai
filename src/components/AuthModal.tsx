import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BRANDING } from '../config/branding';
import { 
  X, 
  Mail, 
  Lock, 
  User as UserIcon, 
  Smartphone, 
  Send, 
  Shield, 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  ArrowLeft 
} from 'lucide-react';
import { 
  RecaptchaVerifier, 
  signInWithPhoneNumber, 
  ConfirmationResult 
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { formatAuthError, validatePasswordStrength } from '../services/authService';

interface AuthModalProps {
  isOpen: boolean;
  onClose?: () => void;
  defaultMode?: 'signin' | 'signup' | 'phone';
  inline?: boolean;
}

const COUNTRY_CODES = [
  { code: '+1', country: 'US/CA' },
  { code: '+91', country: 'IN' },
  { code: '+44', country: 'UK' },
  { code: '+61', country: 'AU' },
  { code: '+49', country: 'DE' },
  { code: '+33', country: 'FR' },
  { code: '+81', country: 'JP' },
  { code: '+65', country: 'SG' },
  { code: '+971', country: 'UAE' },
  { code: '+86', country: 'CN' },
];

export const AuthModal: React.FC<AuthModalProps> = ({ 
  isOpen, 
  onClose, 
  defaultMode = 'signin',
  inline = false
}) => {
  const { 
    signInWithGoogle, 
    signInWithApple, 
    signInWithEmail, 
    signUpWithEmail, 
    sendPasswordReset 
  } = useAuth();

  const [tab, setTab] = useState<'signin' | 'signup' | 'forgot' | 'phone'>(
    defaultMode === 'signup' ? 'signup' : defaultMode === 'phone' ? 'phone' : 'signin'
  );

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Phone states
  const [countryCode, setCountryCode] = useState('+1');
  const [phoneInput, setPhoneInput] = useState('');
  const [formattedPhone, setFormattedPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [resendTimer, setResendTimer] = useState(0);

  // UI state
  const [loading, setLoading] = useState(false);
  const [actionLoadingText, setActionLoadingText] = useState('Please wait...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setInterval(() => {
      setResendTimer((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendTimer]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    setActionLoadingText('Connecting with Google...');
    try {
      await signInWithGoogle();
      if (onClose) onClose();
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    setActionLoadingText('Connecting with Apple ID...');
    try {
      await signInWithApple();
      if (onClose) onClose();
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    setActionLoadingText('Signing in...');
    try {
      await signInWithEmail(email, password);
      if (onClose) onClose();
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email and a strong password.');
      return;
    }
    const pwError = validatePasswordStrength(password);
    if (pwError) {
      setErrorMsg(pwError);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter your password.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    setActionLoadingText(`Creating your ${BRANDING.appName} account...`);
    try {
      await signUpWithEmail(name, email, password);
      if (onClose) onClose();
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    setActionLoadingText('Sending password reset email...');
    try {
      await sendPasswordReset(email);
      setSuccessMsg(`Password reset email sent to ${email.trim()}. Please check your inbox and follow the instructions.`);
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  // Phone Auth reCAPTCHA & OTP Handling
  const initRecaptchaVerifier = () => {
    if ((window as any).recaptchaVerifier) {
      try {
        (window as any).recaptchaVerifier.clear();
      } catch (e) {}
      (window as any).recaptchaVerifier = null;
    }

    const container = document.getElementById('recaptcha-container');
    if (!container) {
      throw new Error("reCAPTCHA container missing in DOM");
    }
    container.innerHTML = '';

    const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
      size: 'invisible',
      callback: () => {},
      'expired-callback': () => {
        setErrorMsg("reCAPTCHA expired. Please try sending OTP again.");
      }
    });

    (window as any).recaptchaVerifier = verifier;
    return verifier;
  };

  const handleSendPhoneOtp = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    let cleaned = phoneInput.trim();
    let full = cleaned;
    if (!cleaned.startsWith('+')) {
      let digits = cleaned.replace(/\D/g, '');
      if (digits.startsWith('0')) digits = digits.replace(/^0+/, '');
      full = `${countryCode}${digits}`;
    }

    if (!/^\+[1-9]\d{6,14}$/.test(full)) {
      setErrorMsg(`Invalid phone format (${full}). Please enter a valid number with country code.`);
      return;
    }

    setLoading(true);
    setActionLoadingText('Sending verification code...');
    try {
      const appVerifier = initRecaptchaVerifier();
      const confirmation = await signInWithPhoneNumber(auth, full, appVerifier);
      setConfirmationResult(confirmation);
      setFormattedPhone(full);
      setResendTimer(60);
      setSuccessMsg(`OTP sent successfully to ${full}`);
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (!confirmationResult || otp.length < 6) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    setActionLoadingText('Verifying OTP code...');
    try {
      await confirmationResult.confirm(otp.trim());
      if (onClose) onClose();
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={inline ? "w-full flex items-center justify-center py-8 relative" : "fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl"}>
      {/* Container for Firebase reCAPTCHA */}
      <div id="recaptcha-container" className="fixed bottom-2 right-2 z-50"></div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="w-full max-w-lg bg-[#0b0f17] border border-white/10 rounded-3xl p-8 shadow-2xl relative overflow-hidden"
      >
        {/* Glow decoration */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-brand-accent/10 rounded-full blur-[80px] pointer-events-none" />
        
        {/* Close Button if closable */}
        {onClose && (
          <button 
            onClick={onClose}
            className="absolute top-6 right-6 p-2 rounded-full bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        )}

        {/* Header */}
        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-accent/10 border border-brand-accent/20 text-brand-accent text-[10px] font-bold uppercase tracking-widest mb-1">
            {BRANDING.appName}
          </div>
          <h2 className="text-3xl font-display font-bold text-white tracking-tight">
            {tab === 'signin' && `Welcome to ${BRANDING.appShortName}`}
            {tab === 'signup' && 'Create Your Account'}
            {tab === 'forgot' && 'Reset Password'}
            {tab === 'phone' && 'Mobile OTP Sign In'}
          </h2>
          <p className="text-sm text-white/40">
            {tab === 'signin' && 'Sign in to access your projects and virtual photoshoots.'}
            {tab === 'signup' && 'Start generating ultra-realistic AI models in seconds.'}
            {tab === 'forgot' && 'Enter your email to receive a password reset link.'}
            {tab === 'phone' && 'Sign in securely with one-time SMS verification.'}
          </p>
        </div>

        {/* Alerts */}
        <AnimatePresence>
          {errorMsg && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-4 p-3.5 bg-red-500/10 border border-red-500/25 rounded-2xl flex items-start gap-2.5 text-xs text-red-400"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMsg}</div>
              <button onClick={() => setErrorMsg(null)} className="text-red-400/60 hover:text-red-400">
                <X size={14} />
              </button>
            </motion.div>
          )}

          {successMsg && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-4 p-3.5 bg-emerald-500/10 border border-emerald-500/25 rounded-2xl flex items-start gap-2.5 text-xs text-emerald-400"
            >
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{successMsg}</div>
              <button onClick={() => setSuccessMsg(null)} className="text-emerald-400/60 hover:text-emerald-400">
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tab Selector */}
        {tab !== 'forgot' && (
          <div className="grid grid-cols-3 gap-1 bg-white/5 p-1 rounded-2xl mb-6">
            <button
              type="button"
              onClick={() => { setTab('signin'); setErrorMsg(null); setSuccessMsg(null); }}
              className={`py-2 text-xs font-semibold rounded-xl transition-all ${
                tab === 'signin' ? 'bg-brand-accent text-black shadow-lg font-bold' : 'text-white/50 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setTab('signup'); setErrorMsg(null); setSuccessMsg(null); }}
              className={`py-2 text-xs font-semibold rounded-xl transition-all ${
                tab === 'signup' ? 'bg-brand-accent text-black shadow-lg font-bold' : 'text-white/50 hover:text-white'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => { setTab('phone'); setErrorMsg(null); setSuccessMsg(null); }}
              className={`py-2 text-xs font-semibold rounded-xl transition-all ${
                tab === 'phone' ? 'bg-brand-accent text-black shadow-lg font-bold' : 'text-white/50 hover:text-white'
              }`}
            >
              Mobile OTP
            </button>
          </div>
        )}

        {/* Social Buttons (for Sign In & Sign Up) */}
        {(tab === 'signin' || tab === 'signup') && (
          <div className="space-y-3 mb-6">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full h-12 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-2xl flex items-center justify-center gap-3 text-sm font-semibold text-white transition-all disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              <span>Continue with Google</span>
            </button>

            <button
              type="button"
              onClick={handleAppleSignIn}
              disabled={loading}
              className="w-full h-12 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-2xl flex items-center justify-center gap-3 text-sm font-semibold text-white transition-all disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white shrink-0">
                <path d="M17.05 20.28c-.96.95-2.04 1.72-3.24 1.72-1.16 0-1.54-.71-2.94-.71-1.41 0-1.84.71-2.94.71-1.16 0-2.31-.83-3.27-1.72-1.96-1.95-3.46-5.52-3.46-8.62 0-4.85 3.03-7.41 5.91-7.41 1.54 0 2.84.96 3.78.96.93 0 2.41-1.15 4.21-1.15 1.8 0 4.1.91 5.48 2.85-3.41 1.99-2.86 6.36.57 7.78-1.3 2.94-3.14 5.2-4.34 6.38zM12.03 5.07c-.02-2.13 1.76-3.95 3.86-4.07.21 2.29-1.98 4.34-3.86 4.07z"/>
              </svg>
              <span>Continue with Apple ID</span>
            </button>

            <div className="relative flex items-center justify-center py-2">
              <div className="w-full border-t border-white/10"></div>
              <span className="absolute px-3 bg-[#0b0f17] text-[10px] uppercase font-bold tracking-widest text-white/40">
                or with email
              </span>
            </div>
          </div>
        )}

        {/* Tab 1: Sign In */}
        {tab === 'signin' && (
          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Email Address</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/20 focus:border-brand-accent outline-none transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Password</label>
                <button
                  type="button"
                  onClick={() => { setTab('forgot'); setErrorMsg(null); setSuccessMsg(null); }}
                  className="text-xs text-brand-accent hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/20 focus:border-brand-accent outline-none transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 bg-brand-accent hover:bg-brand-accent/90 text-black font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>{actionLoadingText}</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => { setTab('signup'); setErrorMsg(null); setSuccessMsg(null); }}
                className="text-xs text-white/40 hover:text-white transition-colors"
              >
                Don't have an account? <span className="text-brand-accent font-semibold">Create Account</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Create Account (Sign Up) */}
        {tab === 'signup' && (
          <form onSubmit={handleEmailSignUp} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Full Name</label>
              <div className="relative">
                <UserIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivers"
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/20 focus:border-brand-accent outline-none transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Email Address</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/20 focus:border-brand-accent outline-none transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars (A-Z, a-z, 0-9)"
                    className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/20 focus:border-brand-accent outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Confirm Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/20 focus:border-brand-accent outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 bg-brand-accent hover:bg-brand-accent/90 text-black font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-3"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>{actionLoadingText}</span>
                </>
              ) : (
                <span>Create Account</span>
              )}
            </button>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => { setTab('signin'); setErrorMsg(null); setSuccessMsg(null); }}
                className="text-xs text-white/40 hover:text-white transition-colors"
              >
                Already have an account? <span className="text-brand-accent font-semibold">Sign In</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 3: Forgot Password */}
        {tab === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Registered Email Address</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/20 focus:border-brand-accent outline-none transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 bg-brand-accent hover:bg-brand-accent/90 text-black font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>{actionLoadingText}</span>
                </>
              ) : (
                <span>Send Reset Email</span>
              )}
            </button>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => { setTab('signin'); setErrorMsg(null); setSuccessMsg(null); }}
                className="inline-flex items-center gap-1.5 text-xs text-white/50 hover:text-white transition-colors"
              >
                <ArrowLeft size={14} /> Back to Sign In
              </button>
            </div>
          </form>
        )}

        {/* Tab 4: Mobile OTP (Phone) */}
        {tab === 'phone' && (
          <div className="space-y-4">
            {!confirmationResult ? (
              <>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Mobile Number</label>
                  <div className="flex gap-2">
                    <select
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-3 text-xs text-white focus:outline-none focus:border-brand-accent appearance-none cursor-pointer max-w-[120px]"
                    >
                      {COUNTRY_CODES.map((item) => (
                        <option key={item.code} value={item.code} className="bg-neutral-900 text-white">
                          {item.code} ({item.country})
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-white placeholder:text-white/20 focus:border-brand-accent outline-none font-mono"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSendPhoneOtp}
                  disabled={loading || !phoneInput.trim()}
                  className="w-full h-12 bg-brand-accent hover:bg-brand-accent/90 text-black font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>{actionLoadingText}</span>
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      <span>Send Verification Code</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                <div className="p-3 bg-white/5 border border-white/10 rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <span className="text-white/40 block text-[9px] uppercase font-bold">Code sent to</span>
                    <span className="text-brand-accent font-bold font-mono">{formattedPhone}</span>
                  </div>
                  <button 
                    onClick={() => { setConfirmationResult(null); setOtp(''); }}
                    className="text-xs text-white/50 hover:text-white underline"
                  >
                    Change Number
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-white/50">Enter 6-Digit Code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-center tracking-[0.8em] font-mono text-2xl font-bold text-white outline-none focus:border-brand-accent"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleVerifyPhoneOtp}
                  disabled={loading || otp.length < 6}
                  className="w-full h-12 bg-brand-accent hover:bg-brand-accent/90 text-black font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>{actionLoadingText}</span>
                    </>
                  ) : (
                    <>
                      <Shield size={16} />
                      <span>Verify & Continue</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={handleSendPhoneOtp}
                    disabled={loading || resendTimer > 0}
                    className="text-brand-accent hover:underline disabled:opacity-40 disabled:no-underline"
                  >
                    {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setConfirmationResult(null); setOtp(''); }}
                    className="text-white/40 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};
