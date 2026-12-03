import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { 
  User, 
  Camera, 
  Layers, 
  Download, 
  Plus, 
  ChevronRight, 
  Loader2, 
  Sparkles,
  Image as ImageIcon,
  Grid,
  RefreshCw,
  ArrowRight,
  LogOut,
  Shield,
  Users,
  Zap,
  Trash2,
  Ban,
  Unlock,
  Mail,
  Send,
  UserPlus,
  Clock,
  ChevronDown,
  Lock,
  X,
  Upload,
  Key,
  Settings,
  Smartphone,
  Monitor,
  CheckSquare,
  Square,
  Info,
  Video,
  Cpu,
  FolderOpen,
  Eye,
  Maximize2
} from 'lucide-react';
import { auth, db, googleProvider, appleProvider } from './firebase';
import { 
  signInWithPopup, 
  onAuthStateChanged, 
  signOut, 
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  RecaptchaVerifier,
  ConfirmationResult
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  query, 
  where, 
  onSnapshot, 
  serverTimestamp,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  orderBy,
  limit,
  Timestamp,
  getDocFromServer
} from 'firebase/firestore';

// --- Firestore Error Handling ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errMessage = error instanceof Error ? error.message : String(error);

  if (
    errMessage.includes('unavailable') ||
    errMessage.includes('client is offline') ||
    errMessage.includes('Missing or insufficient permissions') ||
    errMessage.includes('permission-denied')
  ) {
    console.warn(`Firestore access note for ${operationType} on ${path}:`, errMessage);
    return;
  }

  console.error(`Firestore Error (${operationType} on ${path}):`, errMessage);
}

import { generateModelImage, generatePose, generatePhotoshoot, generateDesignerPhotoshoot, enhanceImage, setGenerationMode, getGenerationMode, fetchStudioHistory, clearProjectMediaApi, upscaleImageApi } from './services/geminiService';
import { getAuthToken, resendVerificationEmail } from './services/authService';
import { PricingModal } from './components/PricingModal';
import { DesignerPanel } from './components/DesignerPanel';
import { VirtualTryOn } from './components/VirtualTryOn';
import { useAuth } from './context/AuthContext';
import { AuthModal } from './components/AuthModal';
import { SpotlightNavbar } from './components/ui/spotlight-navbar';
import { GenerateButton } from './components/ui/generate-button';
import { AnimatedButton } from './components/ui/animated-button';
import MeteorImpactBorder from './components/lightswind-pro/meteor-impact-border';
import FlipWords from './components/lightswind-pro/flip-words';
import AntigravityBackground from './components/lightswind-pro/antigravity-background';
import { GpuTelemetryModal } from './components/ui/GpuTelemetryModal';
import { Stage5RunwayVideo } from './components/stages/Stage5RunwayVideo';
import { StudioMediaGallery, StudioMediaItem } from './components/StudioMediaGallery';
import { MediaReviewModal, MediaReviewItem } from './components/ui/MediaReviewModal';
import { BrandLogo } from './components/ui/BrandLogo';
import { BRANDING } from './config/branding';

// --- Types ---
import { Layer, Variant } from './types';

interface Project {
  id: string;
  name: string;
  ownerId: string;
  createdAt: Timestamp;
  models?: Model[];
}

interface Model {
  id: string;
  project_id: string;
  image_url: string;
  prompt?: string;
  gender?: string;
  metadata?: string;
  [key: string]: any;
}

interface Pose {
  id: string;
  model_id: string;
  image_url: string;
  pose_type: string;
  category?: string;
  [key: string]: any;
}

// --- Components ---

const Button = ({ children, onClick, disabled, variant = 'primary', className = '' }: any) => {
  const variants = {
    primary: 'ai-button-primary',
    secondary: 'ai-button-secondary',
    ghost: 'hover:bg-neutral-100 text-neutral-600 hover:text-neutral-900'
  };
  
  return (
    <button 
      onClick={onClick} 
      disabled={disabled}
      className={`font-display transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant as keyof typeof variants]} ${className}`}
    >
      {children}
    </button>
  );
};

const Input = ({ label, value, onChange, type = 'text', options, placeholder }: any) => (
  <div className="flex flex-col gap-2 relative z-10">
    <label className="col-header font-semibold text-neutral-700 tracking-wider text-[11px] uppercase">{label}</label>
    {options ? (
      <div className="relative">
        <select 
          value={value} 
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-neutral-50 hover:bg-neutral-100 border border-neutral-300 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 text-neutral-900 font-medium transition-all appearance-none cursor-pointer pr-10 shadow-xs"
        >
          {options.map((opt: string) => (
            <option key={opt} value={opt} className="bg-white text-neutral-900 font-medium">{opt}</option>
          ))}
        </select>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500">
          <ChevronDown size={16} />
        </div>
      </div>
    ) : (
      <input 
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-neutral-50 hover:bg-neutral-100 border border-neutral-300 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 text-neutral-900 placeholder:text-neutral-400 font-medium transition-all shadow-xs"
      />
    )}
  </div>
);

const BackgroundMesh = () => (
  <div className="bg-mesh">
    <div className="mesh-circle w-[600px] h-[600px] bg-brand-secondary/10 -top-[10%] -left-[10%]" />
    <div className="mesh-circle w-[500px] h-[500px] bg-brand-accent/10 top-[40%] -right-[5%]" style={{ animationDelay: '-2s' }} />
    <div className="mesh-circle w-[400px] h-[400px] bg-brand-tertiary/10 -bottom-[5%] left-[20%]" style={{ animationDelay: '-5s' }} />
    <div className="mesh-circle w-[300px] h-[300px] bg-brand-quaternary/5 top-[10%] left-[40%]" style={{ animationDelay: '-8s' }} />
  </div>
);

const Logo = ({ className = "w-10 h-10" }: { className?: string }) => (
  <div 
    className={`${className} relative group cursor-pointer inline-flex items-center justify-center shrink-0`}
    title="VP.ai"
  >
    <img 
      src="/LogoVickyLive_01.png" 
      alt="VP.ai Logo" 
      className="w-full h-full object-contain group-hover:scale-105 transition-transform" 
    />
  </div>
);

const AdminDashboard = ({ currentUserEmail }: { currentUserEmail: string | null }) => {
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'user'>('user');

  const loadAdminData = async () => {
    setAdminError(null);
    try {
      const token = await getAuthToken();
      if (!token) return;

      const [usersRes, invRes] = await Promise.all([
        fetch('/api/admin/users', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/invitations', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (usersRes.ok) {
        const uData = await usersRes.json();
        setAllUsers(uData.users || []);
      } else {
        const err = await usersRes.json().catch(() => ({}));
        setAdminError(err.error || 'Failed to load user directory.');
      }

      if (invRes.ok) {
        const iData = await invRes.json();
        setInvitations(iData.invitations || []);
      }
    } catch (err: any) {
      setAdminError(err.message || 'Failed to load administrative data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const toggleRole = async (userId: string, currentRole: string) => {
    setActionLoading(userId);
    setAdminError(null);
    try {
      const token = await getAuthToken();
      const newRole = currentRole === 'admin' ? 'user' : 'admin';
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: newRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update role');
      setAllUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u)));
    } catch (err: any) {
      setAdminError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const toggleStatus = async (userId: string, currentStatus: string) => {
    setActionLoading(userId);
    setAdminError(null);
    try {
      const token = await getAuthToken();
      const newStatus = currentStatus === 'blocked' ? 'active' : 'blocked';
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      setAllUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, status: newStatus } : u)));
    } catch (err: any) {
      setAdminError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const deleteUser = async (userId: string) => {
    if (!window.confirm("Are you sure you want to delete this user profile? This action cannot be undone.")) return;
    setActionLoading(userId);
    setAdminError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');
      setAllUsers((prev) => prev.filter((u) => u.id !== userId));
    } catch (err: any) {
      setAdminError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const sendInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    setActionLoading('invite');
    setAdminError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/admin/invitations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to create invitation');
      setInviteEmail('');
      await loadAdminData();
    } catch (err: any) {
      setAdminError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const cancelInvitation = async (id: string) => {
    setAdminError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/admin/invitations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to cancel invitation');
      setInvitations((prev) => prev.filter((inv) => inv.id !== id));
    } catch (err: any) {
      setAdminError(err.message);
    }
  };

  const isSuperAdmin = currentUserEmail === 'vicky.vignesh1020@gmail.com';

  return (
    <div className="space-y-12 max-w-6xl mx-auto pb-20">
      <div className="text-center space-y-4">
        <div className="flex justify-center mb-4">
          <div className="px-4 py-1 bg-brand-accent/20 border border-brand-accent/30 rounded-full">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-accent">Super Admin Access</span>
          </div>
        </div>
        <h2 className="text-5xl font-display font-bold text-neutral-900 tracking-tight">Admin Control Center</h2>
        <p className="text-neutral-600">Manage users, invitations, and platform access.</p>
        {adminError && (
          <div className="max-w-xl mx-auto p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">
            {adminError}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="ai-card p-8 space-y-2">
          <p className="col-header">Total Users</p>
          <p className="text-4xl font-display font-bold text-neutral-900">{allUsers.length}</p>
        </div>
        <div className="ai-card p-8 space-y-2">
          <p className="col-header">Admins</p>
          <p className="text-4xl font-display font-bold text-neutral-900">{allUsers.filter(u => u.role === 'admin').length}</p>
        </div>
        <div className="ai-card p-8 space-y-2">
          <p className="col-header">Pending Invites</p>
          <p className="text-4xl font-display font-bold text-neutral-900">{invitations.length}</p>
        </div>
        <div className="ai-card p-8 space-y-2">
          <p className="col-header">Platform Status</p>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-emerald-500 rounded-full animate-pulse" />
            <p className="text-2xl font-display font-bold text-emerald-600 uppercase tracking-widest">Optimal</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="ai-card overflow-hidden">
            <div className="p-8 border-b border-neutral-200 flex justify-between items-center">
              <h3 className="text-xl font-bold flex items-center gap-2 text-neutral-900">
                <Users className="text-neutral-900" size={20} />
                User Directory
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50/80">
                    <th className="p-6 col-header">User</th>
                    <th className="p-6 col-header">Role</th>
                    <th className="p-6 col-header">Status</th>
                    <th className="p-6 col-header">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {allUsers.map(u => (
                    <tr key={u.id} className="border-b border-neutral-100 hover:bg-neutral-50/60 transition-colors">
                      <td className="p-6">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-3">
                            {u.photoURL ? (
                              <img src={u.photoURL} alt={u.displayName || 'User'} className="w-8 h-8 rounded-full border border-neutral-200 shadow-xs object-cover" referrerPolicy="no-referrer" />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-neutral-900 text-white text-xs font-bold flex items-center justify-center border border-neutral-200 shadow-xs">
                                {(u.displayName || u.email || 'U').slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <span className="font-bold text-sm text-neutral-900">{u.displayName || 'Anonymous'}</span>
                          </div>
                          <span className="text-[10px] text-neutral-500 mt-1 ml-11 font-mono">{u.email}</span>
                        </div>
                      </td>
                      <td className="p-6">
                        <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${u.role === 'admin' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700 border border-neutral-200'}`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="p-6">
                        <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${u.status === 'blocked' ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                          {u.status || 'active'}
                        </span>
                      </td>
                      <td className="p-6">
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => toggleRole(u.id, u.role)}
                            disabled={actionLoading === u.id || (u.email === 'vicky.vignesh1020@gmail.com' && !isSuperAdmin)}
                            className="p-1.5 hover:bg-neutral-100 rounded-lg transition-colors text-neutral-500 hover:text-neutral-900 disabled:opacity-30"
                            title={u.role === 'admin' ? 'Demote to User' : 'Promote to Admin'}
                          >
                            {actionLoading === u.id ? <Loader2 size={14} className="animate-spin" /> : <Shield size={14} />}
                          </button>
                          <button 
                            onClick={() => toggleStatus(u.id, u.status)}
                            disabled={actionLoading === u.id || u.email === 'vicky.vignesh1020@gmail.com'}
                            className={`p-1.5 hover:bg-neutral-100 rounded-lg transition-colors disabled:opacity-30 ${u.status === 'blocked' ? 'text-emerald-600' : 'text-neutral-500 hover:text-amber-600'}`}
                            title={u.status === 'blocked' ? 'Unblock User' : 'Block User'}
                          >
                            {u.status === 'blocked' ? <Unlock size={14} /> : <Ban size={14} />}
                          </button>
                          <button 
                            onClick={() => deleteUser(u.id)}
                            disabled={actionLoading === u.id || u.email === 'vicky.vignesh1020@gmail.com'}
                            className="p-1.5 hover:bg-red-50 rounded-lg transition-colors text-neutral-500 hover:text-red-600 disabled:opacity-30"
                            title="Delete User"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-8">
          <div className="ai-card p-8 space-y-6">
            <h3 className="text-xl font-bold flex items-center gap-2 text-neutral-900">
              <UserPlus className="text-neutral-900" size={20} />
              Invite User
            </h3>
            <form onSubmit={sendInvitation} className="space-y-4">
              <div className="space-y-2">
                <label className="col-header">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                  <input 
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="w-full bg-neutral-50 border border-neutral-300 rounded-xl py-3 pl-10 pr-4 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 transition-colors"
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="col-header font-semibold text-neutral-700">Initial Role</label>
                <select 
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as any)}
                  className="w-full bg-neutral-50 border border-neutral-300 rounded-xl py-3 px-4 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 transition-colors appearance-none cursor-pointer"
                >
                  <option value="user" className="bg-white text-neutral-900 font-medium">Standard User</option>
                  <option value="admin" className="bg-white text-neutral-900 font-medium">Administrator</option>
                </select>
              </div>
              <Button 
                type="submit" 
                className="w-full gap-2" 
                disabled={actionLoading === 'invite'}
              >
                {actionLoading === 'invite' ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                Send Invitation
              </Button>
            </form>
          </div>

          <div className="ai-card p-8 space-y-6">
            <h3 className="text-xl font-bold flex items-center gap-2 text-neutral-900">
              <Clock className="text-neutral-700" size={20} />
              Pending Invites
            </h3>
            <div className="space-y-4">
              {invitations.length === 0 ? (
                <p className="text-center py-8 text-neutral-400 text-sm italic">No pending invitations</p>
              ) : (
                invitations.map(inv => (
                  <div key={inv.id} className="flex items-center justify-between p-4 bg-neutral-50 rounded-xl border border-neutral-200">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold truncate max-w-[120px] text-neutral-900">{inv.email}</span>
                      <span className="text-[9px] uppercase tracking-wider text-neutral-500 font-mono">{inv.role}</span>
                    </div>
                    <button 
                      onClick={() => cancelInvitation(inv.id)}
                      className="p-2 hover:bg-red-50 text-neutral-400 hover:text-red-600 rounded-lg transition-colors"
                      title="Cancel Invitation"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const BlockedScreen = ({ onLogout }: { onLogout: () => void }) => (
  <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-8 text-center">
    <div className="w-24 h-24 bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/20">
      <Ban size={48} className="text-red-500" />
    </div>
    <div className="space-y-4 max-w-md">
      <h2 className="text-4xl font-display font-bold text-neutral-900">Access Restricted</h2>
      <p className="text-neutral-600 leading-relaxed">
        Your account has been suspended by the platform administrator. If you believe this is a mistake, please contact support.
      </p>
    </div>
    <Button variant="secondary" onClick={onLogout} className="gap-2">
      <LogOut size={18} /> Sign Out
    </Button>
  </div>
);

const COUNTRY_CODES = [
  { code: '+1', country: 'US / Canada' },
  { code: '+91', country: 'India' },
  { code: '+44', country: 'UK' },
  { code: '+61', country: 'Australia' },
  { code: '+971', country: 'UAE' },
  { code: '+49', country: 'Germany' },
  { code: '+33', country: 'France' },
  { code: '+81', country: 'Japan' },
  { code: '+65', country: 'Singapore' },
  { code: '+86', country: 'China' },
  { code: '+966', country: 'Saudi Arabia' },
  { code: '+55', country: 'Brazil' },
  { code: '+52', country: 'Mexico' },
  { code: '+34', country: 'Spain' },
  { code: '+39', country: 'Italy' },
  { code: '+31', country: 'Netherlands' },
  { code: '+62', country: 'Indonesia' },
  { code: '+60', country: 'Malaysia' },
  { code: '+63', country: 'Philippines' },
  { code: '+92', country: 'Pakistan' },
  { code: '+880', country: 'Bangladesh' },
  { code: '+234', country: 'Nigeria' },
  { code: '+27', country: 'South Africa' },
  { code: '+82', country: 'South Korea' }
];

const normalizeToE164 = (rawInput: string, defaultCode: string): { fullPhone: string | null; error?: string } => {
  let cleaned = rawInput.trim();
  if (!cleaned) {
    return { fullPhone: null, error: 'Please enter your mobile phone number.' };
  }

  // Handle international '00' prefix
  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }

  let full: string;
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '');
    full = `+${digits}`;
  } else {
    let digits = cleaned.replace(/\D/g, '');
    // Strip leading trunk zero (e.g. 09876543210 -> 9876543210)
    if (digits.startsWith('0')) {
      digits = digits.replace(/^0+/, '');
    }
    const prefix = defaultCode.startsWith('+') ? defaultCode : `+${defaultCode}`;
    full = `${prefix}${digits}`;
  }

  // E.164 specification: + followed by 7 to 15 digits
  const e164Regex = /^\+[1-9]\d{6,14}$/;
  if (!e164Regex.test(full)) {
    return {
      fullPhone: null,
      error: `Invalid phone format (${full}). Please enter a valid number with country code (between 7 and 15 digits).`
    };
  }

  return { fullPhone: full };
};

const parseAuthError = (err: any): string => {
  const code = err?.code || '';
  const msg = err?.message || String(err);
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  if (code === 'auth/invalid-phone-number') {
    return 'Invalid phone number format. Please ensure you include your country code in E.164 format (e.g., +1 415 555 2671 or +91 98765 43210).';
  }
  if (code === 'auth/missing-phone-number') {
    return 'Please enter a valid mobile phone number.';
  }
  if (code === 'auth/invalid-verification-code') {
    return 'The 6-digit OTP code you entered is incorrect. Please check your SMS and try again.';
  }
  if (code === 'auth/code-expired') {
    return 'The OTP verification code has expired. Please click "Resend OTP" to request a fresh code.';
  }
  if (code === 'auth/quota-exceeded') {
    return 'SMS quota exceeded for this Firebase project. To test, use test phone numbers in Firebase Console > Authentication > Sign-in method > Phone numbers for testing, or upgrade to Blaze plan.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many SMS/OTP requests from this device or network. Please wait a few minutes before trying again.';
  }
  if (code === 'auth/captcha-check-failed') {
    return 'reCAPTCHA verification failed or was cancelled. Please try sending the verification code again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Phone Authentication is not enabled in Firebase Console. Go to Firebase Console > Authentication > Sign-in method > Phone, and toggle Enable.';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Domain not authorized: "${currentHost}" is not listed in Firebase Console > Authentication > Settings > Authorized domains. Please add "${currentHost}" to authorized domains.`;
  }
  if (code === 'auth/invalid-app-credential') {
    return 'SMS app credential verification failed. Please verify that reCAPTCHA is not blocked and your domain is authorized in Firebase.';
  }
  if (code === 'auth/billing-not-enabled') {
    return 'Phone Authentication requires billing to be enabled in Firebase / Google Cloud for real SMS delivery. You can also configure test numbers in Firebase Console.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error: Could not reach Firebase Authentication. Please check your internet connection.';
  }
  if (code === 'auth/session-expired') {
    return 'Verification session has expired. Please request a new verification code.';
  }
  return msg || 'An authentication error occurred. Please try again.';
};

const LoginScreen = ({ onLogin }: { onLogin?: (p: 'google' | 'apple' | 'email' | 'phone', data?: any) => void }) => {
  return (
    <div className="w-full max-w-lg mx-auto py-6">
      <AuthModal isOpen={true} inline={true} />
    </div>
  );
};

const HowToUse = () => (
  <div className="ai-card p-12 max-w-4xl mx-auto space-y-12">
    <div className="text-center space-y-4">
      <h2 className="text-5xl font-display font-bold text-neutral-900 tracking-tight">How It Works</h2>
      <p className="text-neutral-600">Master the art of virtual photoshoots in four simple steps.</p>
    </div>
    
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
      {[
        { step: "01", title: "Create Project", desc: "Organize your work by creating a dedicated project for your collection." },
        { step: "02", title: "Generate Model", desc: "Describe your ideal model or upload a reference image to start." },
        { step: "03", title: "Select Poses", desc: "Choose from our library of professional fashion poses for your model." },
        { step: "04", title: "Download Assets", desc: "Export high-resolution images ready for your marketing channels." }
      ].map((s, i) => (
        <div key={i} className="p-8 bg-neutral-50 rounded-3xl border border-neutral-200/90 shadow-xs space-y-4">
          <span className="text-4xl font-display font-bold text-neutral-300">{s.step}</span>
          <h3 className="text-xl font-bold text-neutral-900">{s.title}</h3>
          <p className="text-neutral-600 leading-relaxed text-sm">{s.desc}</p>
        </div>
      ))}
    </div>
  </div>
);

const PrivacyPolicy = () => (
  <div className="ai-card p-12 max-w-4xl mx-auto space-y-8">
    <h2 className="text-4xl font-display font-bold text-neutral-900 tracking-tight">Privacy Policy</h2>
    <div className="space-y-6 text-neutral-600 leading-relaxed text-sm">
      <section className="space-y-3">
        <h3 className="text-xl font-bold text-neutral-900">1. Data Collection</h3>
        <p>We collect minimal data required to provide our AI generation services. This includes project names, generation parameters, and images you upload for pose generation.</p>
      </section>
      <section className="space-y-3">
        <h3 className="text-xl font-bold text-neutral-900">2. Image Usage</h3>
        <p>Images generated or uploaded are used solely for your projects. We do not use your personal images to train our base models without explicit consent.</p>
      </section>
      <section className="space-y-3">
        <h3 className="text-xl font-bold text-neutral-900">3. Security</h3>
        <p>We implement industry-standard security measures to protect your data. All connections are encrypted via SSL, and access to your projects is restricted to your account.</p>
      </section>
    </div>
  </div>
);

const APIAccess = () => (
  <div className="ai-card p-12 max-w-4xl mx-auto space-y-8">
    <h2 className="text-4xl font-display font-bold text-neutral-900 tracking-tight">API Access</h2>
    <div className="space-y-6">
      <div className="p-6 bg-neutral-100 border border-neutral-200 rounded-2xl">
        <p className="text-neutral-900 font-bold mb-2">Developer Preview</p>
        <p className="text-neutral-600 text-sm">Our API is currently in closed beta. We are working on providing programmatic access to our model and pose generation engines.</p>
      </div>
      <div className="space-y-4">
        <h3 className="text-xl font-bold text-neutral-900">Enterprise Inquiries</h3>
        <p className="text-neutral-600 text-sm">If you are an enterprise fashion brand interested in integrating {BRANDING.appName} into your creative production workflow, please contact our solutions team at {BRANDING.supportEmail}.</p>
        <Button className="mt-4">Join Waitlist</Button>
      </div>
    </div>
  </div>
);

const compressImage = async (base64Str: string, maxWidth = 1920, quality = 0.92): Promise<string> => {
  if (!base64Str || base64Str.startsWith('http') || base64Str.startsWith('/storage')) {
    return base64Str;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        const result = canvas.toDataURL('image/jpeg', quality);
        
        // Firestore limit is 1MB. If Firestore is active and payload exceeds safe size:
        if (result.length > 950000 && quality > 0.4) {
          resolve(compressImage(base64Str, Math.round(maxWidth * 0.85), quality - 0.1));
        } else {
          resolve(result);
        }
      } else {
        resolve(base64Str);
      }
    };
    img.onerror = () => resolve(base64Str);
  });
};

const flattenTransparency = async (base64: string): Promise<string> => {
  if (!base64) return base64;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(base64);
      
      // Draw white background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Draw image
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', 0.95)); // JPEG naturally removes transparency
    };
    img.onerror = reject;
    img.src = base64;
  });
};

const SKIN_COLOR_OPTIONS = [
  'Peach / Warm Undertone',
  'Porcelain',
  'Warm Ivory',
  'Alabaster',
  'Fair',
  'Light',
  'Medium',
  'Olive',
  'Golden Tan',
  'Tan',
  'Rich Espresso',
  'Brown',
  'Dark Brown',
  'Black'
];

const BODY_TYPE_OPTIONS: Record<string, string[]> = {
  Male: ['Athletic / V-Taper', 'Muscular Defined', 'Lean Runway', 'Broad & Tall', 'Slim Tailored'],
  'Non-binary': ['Androgynous Lean', 'Fluid Minimalist', 'Slim Runway', 'Athletic Neutral'],
  Female: ['Slim', 'Athletic', 'Curvy', 'Plus Size', 'Hourglass']
};

const HAIR_STYLE_OPTIONS: Record<string, string[]> = {
  Male: ['Fade with Textured Crop', 'Classic Slicked Back', 'Messy Textured Quiff', 'Pompadour', 'Buzz Cut', 'Long Flowing Wavy', 'Man Bun', 'Clean Shaven Head'],
  'Non-binary': ['Textured Wolf Cut', 'Androgynous Shag', 'Slicked Back Wet Look', 'Asymmetric Undercut', 'Soft Curtain Bangs', 'Modern Mullet', 'Bleached Buzz Cut'],
  Female: ['Long wavy', 'Long straight', 'Short crop', 'Bob', 'Shoulder length', 'Curly', 'Afro', 'Braids', 'Ponytail', 'Updo', 'Buzz cut', 'Bald']
};

const FACE_DETAILS_OPTIONS: Record<string, string[]> = {
  Male: ['Chiseled Jawline', 'Clean-Shaven Sharp Cheekbones', 'Strong Masculine Brow', 'Defined Square Jawline', 'Sculpted Angular Features'],
  'Non-binary': ['Balanced Androgynous Symmetry', 'Sculpted Neutral Cheekbones', 'Soft Angular Contours', 'Striking Minimalist Eyes'],
  Female: ['Symmetrical, sharp jawline', 'Soft round features', 'High cheekbones', 'Freckles', 'Mature with character lines', 'Striking eyes']
};

const FACIAL_HAIR_OPTIONS = [
  'Clean Shaven',
  '5 O\'Clock Shadow',
  'Designer Stubble',
  'Neat Short Boxed Beard',
  'Full Groomed Beard'
];

const FOOT_TYPE_OPTIONS = [
  'Not Required',
  'Natural Barefoot',
  'High Arch Pedicured',
  'Slender Runway Feet',
  'Delicate Painted Nails (Classic Red)',
  'Delicate Painted Nails (Nude French)',
  'Athletic Defined'
];

const FOOTWEAR_TYPE_OPTIONS = [
  'Not Required',
  'Barefoot / No Footwear',
  'Stiletto High Heels',
  'Platform Strappy Heels',
  'Pointed Toe Pumps',
  'Minimalist Leather Mules',
  'Chunky Designer Sneakers',
  'Classic Italian Leather Loafers',
  'Knee-High Leather Boots',
  'Ankle Chelsea Boots',
  'Strappy Gladiator Sandals',
  'Formal Patent Leather Oxfords'
];

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [models, setModels] = useState<Model[]>([]);
  const [selectedModel, setSelectedModel] = useState<Model | null>(null);
  const [poses, setPoses] = useState<Pose[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [stage, setStage] = useState<'landing' | 'stage1' | 'stage2' | 'stage3' | 'stage4' | 'stage5' | 'how-to-use' | 'privacy' | 'api-access' | 'admin' | 'setup-guide'>('landing');
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const { user, userProfile, setUserProfile, refreshProfile, loading: authLoading, signOut } = useAuth();
  const [verificationSentMsg, setVerificationSentMsg] = useState<string | null>(null);
  const [isGpuModalOpen, setIsGpuModalOpen] = useState(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [galleryCount, setGalleryCount] = useState(0);
  const [galleryRefreshTrigger, setGalleryRefreshTrigger] = useState(0);

  const loadStudioHistoryCount = async () => {
    try {
      const items = await fetchStudioHistory();
      setGalleryCount(items?.length || 0);
    } catch {
      // quiet
    }
  };

  useEffect(() => {
    loadStudioHistoryCount();
  }, [galleryRefreshTrigger]);

  // Ensure default studio project is active so generation works immediately without logins
  useEffect(() => {
    if (!currentProject) {
      const defaultProject: Project = {
        id: 'studio_collection',
        name: 'Studio Collection',
        ownerId: 'local_studio',
        createdAt: { toDate: () => new Date() } as any,
        models: []
      };
      setCurrentProject(defaultProject);
      setProjects(prev => prev.length === 0 ? [defaultProject] : prev);
    }
  }, []);

  const handleSelectFromGallery = (item: StudioMediaItem) => {
    const modelObj: Model = {
      id: item.id,
      project_id: currentProject?.id || 'studio_collection',
      image_url: item.url || item.image || '',
      gender: item.metadata?.gender || 'Female',
      age: item.metadata?.age || '25',
      ethnicity: item.metadata?.ethnicity || 'Fashion',
      skinColor: item.metadata?.skinColor || 'Fair',
      bodyType: item.metadata?.bodyType || 'Slim',
      hairStyle: item.metadata?.hairStyle || 'Editorial',
      faceDetails: item.metadata?.faceDetails || 'High cheekbones',
      faceExpression: item.metadata?.faceExpression || 'Neutral',
      clothing: item.metadata?.clothing || 'Studio garment',
      lighting: item.metadata?.lighting || 'Softbox',
      mood: item.metadata?.mood || 'Neutral',
      cameraAngle: item.metadata?.cameraAngle || 'Full body shot',
      background: item.metadata?.background || 'Studio',
      customPrompt: item.prompt || '',
      metadata: JSON.stringify(item.metadata || {})
    };
    setSelectedModel(modelObj);
    setModels(prev => [modelObj, ...prev.filter(m => m.id !== item.id)]);
    if (stage !== 'stage3') {
      setStage('stage2');
    }
  };

  // Stage 2 State
  const [stage2TopWear, setStage2TopWear] = useState<string | null>(null);
  const [stage2BottomWear, setStage2BottomWear] = useState<string | null>(null);
  const [stage2Dress, setStage2Dress] = useState<string | null>(null);
  const [stage2Jacket, setStage2Jacket] = useState<string | null>(null);
  const [stage2Shoes, setStage2Shoes] = useState<string | null>(null);
  // Stage 1 Custom Size State
  const [stage1CustomSize, setStage1CustomSize] = useState<boolean>(false);
  const [stage1ResolutionPreset, setStage1ResolutionPreset] = useState<string>('896x1152');
  const [stage1CustomWidth, setStage1CustomWidth] = useState<number>(896);
  const [stage1CustomHeight, setStage1CustomHeight] = useState<number>(1152);

  const [stage2Accessories, setStage2Accessories] = useState<string | null>(null);
  const [stage2Bag, setStage2Bag] = useState<string | null>(null);
  const [stage2Prompt, setStage2Prompt] = useState<string>('High-end fashion editorial, studio lighting, highly detailed');
  const [stage2NegativePrompt, setStage2NegativePrompt] = useState<string>('deformed, distorted, ugly, blurry, bad anatomy, bad hands, low quality, watermark, signature');
  const [stage2CustomSize, setStage2CustomSize] = useState<boolean>(false);
  const [stage2ResolutionPreset, setStage2ResolutionPreset] = useState<string>('896x1152');
  const [stage2CustomWidth, setStage2CustomWidth] = useState<number>(896);
  const [stage2CustomHeight, setStage2CustomHeight] = useState<number>(1152);
  const [poseCustomPrompt, setPoseCustomPrompt] = useState<string>('');
  const [stage2Results, setStage2Results] = useState<string[]>([]);

  // Keep photoshoot results preserved per project in localStorage
  useEffect(() => {
    if (currentProject?.id) {
      try {
        const saved = localStorage.getItem('VPAI_PHOTOSHOOTS_' + currentProject.id);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setStage2Results(parsed);
          }
        }
      } catch (e) {
        console.warn("Failed to load project photoshoots from cache:", e);
      }
    }
  }, [currentProject?.id]);

  const addStage2Result = (newUrl: string) => {
    setStage2Results(prev => {
      const updated = [newUrl, ...prev.filter(u => u !== newUrl)];
      const projId = currentProject?.id || 'default';
      try {
        localStorage.setItem('VPAI_PHOTOSHOOTS_' + projId, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Universal Media Review Modal State
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewItems, setReviewItems] = useState<MediaReviewItem[]>([]);
  const [reviewInitialIndex, setReviewInitialIndex] = useState(0);

  const openReviewModal = (items: MediaReviewItem[], initialIndex = 0) => {
    if (!items || items.length === 0) return;
    setReviewItems(items);
    setReviewInitialIndex(Math.max(0, Math.min(initialIndex, items.length - 1)));
    setReviewModalOpen(true);
  };

  const [stage1ExportRes, setStage1ExportRes] = useState<'default' | 'hq' | '4k'>('default');
  const [stage2ExportRes, setStage2ExportRes] = useState<'default' | 'hq' | '4k'>('default');
  const [stage3ExportRes, setStage3ExportRes] = useState<'default' | 'hq' | '4k'>('default');
  const [selectedModelIds, setSelectedModelIds] = useState<Set<string>>(new Set());

  // Designer Mode State
  const [isDesignerMode, setIsDesignerMode] = useState(false);
  const [layers, setLayers] = useState<any[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [variants, setVariants] = useState<any[]>([]);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);
  const [isCompressionEnabled, setIsCompressionEnabled] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [showMaskPreview, setShowMaskPreview] = useState(false);

  const handleSaveVariant = () => {
    if (stage2Results.length === 0) return;
    const newVariant: Variant = {
      id: `variant_${Date.now()}`,
      name: `Variant ${variants.length + 1}`,
      layers: JSON.parse(JSON.stringify(layers)),
      outputImage: stage2Results[0]
    };
    setVariants([...variants, newVariant]);
    setActiveVariantId(newVariant.id);
  };

  const handleSwitchVariant = (id: string) => {
    const variant = variants.find(v => v.id === id);
    if (variant) {
      setLayers(JSON.parse(JSON.stringify(variant.layers)));
      setActiveVariantId(id);
      if (variant.outputImage) {
        setStage2Results([variant.outputImage]);
      }
    }
  };

  const handleAutoColorways = async () => {
    if (!selectedModel || layers.length === 0) return;
    setLoading(true);
    try {
      // Logic to generate 3 variants with different colors
      const colors = ['#FF5733', '#33FF57', '#3357FF'];
      const newVariants = [];
      
      for (const color of colors) {
        const modifiedLayers = layers.map(l => ({
          ...l,
          material: { ...l.material, colorHex: color }
        }));
        
        const rawImageUrl = await generateDesignerPhotoshoot(selectedModel.image_url, modifiedLayers);
        const imageUrl = await compressImage(rawImageUrl);
        
        newVariants.push({
          id: `v_auto_${Date.now()}_${color}`,
          name: `Colorway ${color}`,
          layers: modifiedLayers,
          outputImage: imageUrl
        });
      }
      
      setVariants([...variants, ...newVariants]);
      setStage2Results([newVariants[0].outputImage, ...stage2Results]);
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  };
  // Stage 4 State
  const [stage4Mode, setStage4Mode] = useState<'fashion' | 'normal'>('fashion');
  const [stage4Category, setStage4Category] = useState('Dress');
  const [stage4Style, setStage4Style] = useState('Luxury');
  const [stage4Resolution, setStage4Resolution] = useState('4K');
  const [stage4Duration, setStage4Duration] = useState(5);
  const [stage4Image, setStage4Image] = useState<string | null>(null);
  const [stage4Analysis, setStage4Analysis] = useState<any>(null);
  const [stage4Prompt, setStage4Prompt] = useState('');
  const [stage4VideoUrl, setStage4VideoUrl] = useState<string | null>(null);
  const [stage4Loading, setStage4Loading] = useState(false);
  const [stage4History, setStage4History] = useState<any[]>([]);

  const handleSelectImageForStage4 = async (base64: string) => {
    setStage4Loading(true);
    try {
      const compressed = await compressImage(base64, 1440, 0.85);
      setStage4Image(compressed);
      const { analyzeImageForVideo, generateVideoPrompt } = await import('./services/videoService');
      const analysis = await analyzeImageForVideo(compressed);
      setStage4Analysis(analysis);
      const prompt = generateVideoPrompt(analysis, { 
        mode: stage4Mode, 
        category: stage4Category,
        style: stage4Style 
      });
      setStage4Prompt(prompt);
    } catch (err) {
      handleError(err);
    } finally {
      setStage4Loading(false);
    }
  };

  const updateStage4Prompt = (override: { mode?: 'fashion' | 'normal'; category?: string; style?: string }) => {
    const mode = override.mode ?? stage4Mode;
    const category = override.category ?? stage4Category;
    const style = override.style ?? stage4Style;
    if (stage4Analysis) {
      import('./services/videoService').then(({ generateVideoPrompt }) => {
        const p = generateVideoPrompt(stage4Analysis, { mode, category, style });
        setStage4Prompt(p);
      });
    }
  };

  const handleStage4Upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      await handleSelectImageForStage4(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateVideo = async () => {
    if (!stage4Image || !stage4Prompt) return;
    
    setStage4Loading(true);
    setStage4VideoUrl(null); // Clear previous video
    setError(null);
    
    try {
      const { generateVideo } = await import('./services/videoService');
      const videoUrl = await generateVideo(stage4Image, stage4Prompt, {
        resolution: stage4Resolution,
        duration: stage4Duration
      });
      setStage4VideoUrl(videoUrl);
      
      const newEntry = {
        id: `v_${Date.now()}`,
        sourceImage: stage4Image,
        videoUrl,
        prompt: stage4Prompt,
        mode: stage4Mode,
        category: stage4Category,
        settings: {
          resolution: stage4Resolution,
          duration: stage4Duration,
          style: stage4Style
        },
        createdAt: new Date()
      };
      setStage4History(prev => [newEntry, ...prev]);
      loadStudioHistoryCount();
      setGalleryRefreshTrigger(t => t + 1);
      
      // Save to Firestore (Metadata and lightweight thumbnail only to strictly respect 1MB limit)
      if (user) {
        try {
          const thumbnail = stage4Image ? await compressImage(stage4Image, 600, 0.6) : '';
          await addDoc(collection(db, 'videos'), {
            id: newEntry.id,
            sourceImage: thumbnail.length < 800000 ? thumbnail : '',
            videoUrl: videoUrl && videoUrl.length < 500000 ? videoUrl : '',
            prompt: stage4Prompt || '',
            mode: stage4Mode || 'fashion',
            category: stage4Category || 'Dress',
            settings: newEntry.settings || {},
            ownerId: user.uid,
            createdAt: serverTimestamp()
          });
        } catch (dbErr) {
          console.warn("Could not save video history metadata to database:", dbErr);
        }
      }
    } catch (err: any) {
      handleError(err);
    } finally {
      setStage4Loading(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkout') === 'success') {
      refreshProfile().catch(() => {});
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [user]);

  const handleLogout = () => signOut();
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Stage 1 Form
  const [formData, setFormData] = useState({
    gender: 'Female',
    age: '25',
    ethnicity: 'Caucasian',
    skinColor: 'Fair',
    bodyType: 'Slim',
    hairStyle: 'Long wavy',
    facialHair: 'Clean Shaven',
    faceDetails: 'Symmetrical, sharp jawline',
    faceExpression: 'Neutral',
    clothing: 'Minimalist white Bra and Panty',
    lighting: 'Studio softbox',
    mood: 'Neutral',
    cameraAngle: 'Full body shot',
    background: 'Studio white background',
    footType: 'Not Required',
    footwearType: 'Not Required',
    customPrompt: ''
  });

  // Stage 2 Form
  const [poseCount, setPoseCount] = useState('5');
  const [posePack, setPosePack] = useState('Fashion Pose Pack');
  const [poseCategory, setPoseCategory] = useState('Full Body');
  const [poseBackground, setPoseBackground] = useState('Keep the Same Background');
  const [poseGender, setPoseGender] = useState('Female');
  const [genMode, setGenMode] = useState<'gemini' | 'local'>(getGenerationMode() as any);

  const toggleGenMode = () => {
    const newMode = genMode === 'gemini' ? 'local' : 'gemini';
    setGenMode(newMode);
    setGenerationMode(newMode);
  };

  useEffect(() => {
    if (selectedModel?.gender) {
      setPoseGender(selectedModel.gender);
    }
  }, [selectedModel]);

  useEffect(() => {
    if (user) {
      const q = query(
        collection(db, 'projects'), 
        where('ownerId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const projs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project));
        setProjects(projs);
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, 'projects');
      });
      return () => unsubscribe();
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      const q = query(
        collection(db, 'videos'), 
        where('ownerId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(20)
      );
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const history = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setStage4History(history);
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, 'videos');
      });
      return () => unsubscribe();
    }
  }, [user]);

  const [showAPISettings, setShowAPISettings] = useState(false);
  const [localProxyUrl, setLocalProxyUrl] = useState(
    () => localStorage.getItem('VPAI_LOCAL_PROXY_URL') || import.meta.env.VITE_LOCAL_PROXY_URL || 'http://localhost:3000'
  );
  const [localProxyKey, setLocalProxyKey] = useState(
    () => sessionStorage.getItem('VPAI_LOCAL_PROXY_KEY') || ''
  );
  const [proxyTestStatus, setProxyTestStatus] = useState<{ loading: boolean; success?: boolean; message?: string } | null>(null);

  const saveAPISettings = () => {
    localStorage.setItem('VPAI_LOCAL_PROXY_URL', localProxyUrl.trim());
    if (localProxyKey.trim()) {
      sessionStorage.setItem('VPAI_LOCAL_PROXY_KEY', localProxyKey.trim());
    } else {
      sessionStorage.removeItem('VPAI_LOCAL_PROXY_KEY');
    }
    window.location.reload();
  };

  useEffect(() => {
    const savedUrl = localStorage.getItem('VPAI_LOCAL_PROXY_URL');
    const savedKey = sessionStorage.getItem('VPAI_LOCAL_PROXY_KEY');
    if (savedUrl) {
      setLocalProxyUrl(savedUrl);
    } else if (import.meta.env.VITE_LOCAL_PROXY_URL) {
      setLocalProxyUrl(import.meta.env.VITE_LOCAL_PROXY_URL);
    } else {
      setLocalProxyUrl('http://localhost:3000');
    }
    if (savedKey) setLocalProxyKey(savedKey);
  }, []);

  const [confirmClear, setConfirmClear] = useState<string | null>(null);

  const handleClearProjects = async () => {
    if (!user) return;
    if (confirmClear !== 'projects') {
      setConfirmClear('projects');
      setTimeout(() => setConfirmClear(null), 3000);
      return;
    }
    
    setLoading(true);
    try {
      const q = query(collection(db, 'projects'), where('ownerId', '==', user.uid));
      const snapshot = await getDocs(q);
      
      for (const projectDoc of snapshot.docs) {
        // Delete models for this project owned by current user
        const modelsQ = query(collection(db, 'models'), where('ownerId', '==', user.uid), where('project_id', '==', projectDoc.id));
        const modelsSnapshot = await getDocs(modelsQ);
        for (const modelDoc of modelsSnapshot.docs) {
          // Delete poses for this model owned by current user
          const posesQ = query(collection(db, 'poses'), where('ownerId', '==', user.uid), where('model_id', '==', modelDoc.id));
          const posesSnapshot = await getDocs(posesQ);
          const poseDeletePromises = posesSnapshot.docs.map(d => deleteDoc(doc(db, 'poses', d.id)));
          await Promise.all(poseDeletePromises);
          await deleteDoc(doc(db, 'models', modelDoc.id));
        }
        await deleteDoc(doc(db, 'projects', projectDoc.id));
      }
      setConfirmClear(null);
    } catch (err: any) {
      setError("Failed to clear projects: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClearModels = async () => {
    if (!currentProject) return;
    if (confirmClear !== 'models') {
      setConfirmClear('models');
      setTimeout(() => setConfirmClear(null), 3000);
      return;
    }
    
    setLoading(true);
    try {
      // 1. Delete from Firestore if available
      if (user) {
        try {
          const q = query(collection(db, 'models'), where('ownerId', '==', user.uid), where('project_id', '==', currentProject.id));
          const snapshot = await getDocs(q);
          for (const modelDoc of snapshot.docs) {
            const posesQ = query(collection(db, 'poses'), where('ownerId', '==', user.uid), where('model_id', '==', modelDoc.id));
            const posesSnapshot = await getDocs(posesQ);
            const poseDeletePromises = posesSnapshot.docs.map(d => deleteDoc(doc(db, 'poses', d.id)));
            await Promise.all(poseDeletePromises);
            await deleteDoc(doc(db, 'models', modelDoc.id));
          }
        } catch (dbErr) {
          console.warn("Firestore delete skipped or offline:", dbErr);
        }
      }
      
      // 2. Always clear local state, local cache, and local studio storage
      setModels([]);
      setSelectedModel(null);
      setSelectedModelIds(new Set());
      try {
        localStorage.removeItem('VPAI_MODELS_' + currentProject.id);
        await clearProjectMediaApi(currentProject.id, 'model');
      } catch (e) {
        console.warn("Storage clear error:", e);
      }
      setConfirmClear(null);
    } catch (err: any) {
      console.error("Clear models error:", err);
      // Ensure UI clears even on unexpected error
      setModels([]);
      setSelectedModel(null);
      setConfirmClear(null);
    } finally {
      setLoading(false);
    }
  };

  const handleClearPhotoshoots = async () => {
    if (!currentProject) return;
    if (confirmClear !== 'photoshoots') {
      setConfirmClear('photoshoots');
      setTimeout(() => setConfirmClear(null), 3000);
      return;
    }
    
    setStage2Results([]);
    try {
      localStorage.removeItem('VPAI_PHOTOSHOOTS_' + currentProject.id);
      await clearProjectMediaApi(currentProject.id, 'photoshoot');
    } catch (e) {
      console.warn("Storage clear photoshoots error:", e);
    }
    setConfirmClear(null);
  };

  const handleClearPoses = async () => {
    if (!selectedModel) return;
    if (confirmClear !== 'poses') {
      setConfirmClear('poses');
      setTimeout(() => setConfirmClear(null), 3000);
      return;
    }
    
    setLoading(true);
    try {
      if (user) {
        try {
          const q = query(collection(db, 'poses'), where('ownerId', '==', user.uid), where('model_id', '==', selectedModel.id));
          const snapshot = await getDocs(q);
          const deletePromises = snapshot.docs.map(d => deleteDoc(doc(db, 'poses', d.id)));
          await Promise.all(deletePromises);
        } catch (dbErr) {
          console.warn("Firestore delete poses skipped or offline:", dbErr);
        }
      }
      
      setPoses([]);
      try {
        if (currentProject) {
          await clearProjectMediaApi(currentProject.id, 'pose');
        }
      } catch (e) {}
      setConfirmClear(null);
    } catch (err: any) {
      console.error("Clear poses error:", err);
      setPoses([]);
      setConfirmClear(null);
    } finally {
      setLoading(false);
    }
  };

  const createProject = async () => {
    if (!newProjectName.trim()) return;
    if (!user) {
      const localProject = {
        id: `local_${Date.now()}`,
        name: newProjectName,
        ownerId: 'local_studio',
        createdAt: Timestamp.now(),
        models: []
      };
      setProjects(prev => [localProject as any, ...prev]);
      setCurrentProject(localProject as any);
      setNewProjectName('');
      setShowNewProjectModal(false);
      setStage('stage1');
      return;
    }
    try {
      const docRef = await addDoc(collection(db, 'projects'), {
        name: newProjectName,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        models: []
      });
      setNewProjectName('');
      setShowNewProjectModal(false);
      setStage('stage1');
      setCurrentProject({ id: docRef.id, name: newProjectName, ownerId: user.uid, createdAt: Timestamp.now(), models: [] });
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteProject = async (e: React.MouseEvent, projectId: string) => {
    e.stopPropagation();
    if (confirmClear !== `project_${projectId}`) {
      setConfirmClear(`project_${projectId}`);
      setTimeout(() => setConfirmClear(null), 3000);
      return;
    }
    try {
      await deleteDoc(doc(db, 'projects', projectId));
      setConfirmClear(null);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleClearAllProjects = async () => {
    if (confirmClear !== 'all_projects') {
      setConfirmClear('all_projects');
      setTimeout(() => setConfirmClear(null), 3000);
      return;
    }
    try {
      setLoading(true);
      const deletePromises = projects.map(p => deleteDoc(doc(db, 'projects', p.id)));
      await Promise.all(deletePromises);
      setConfirmClear(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      const compressedBase64 = await compressImage(base64);
      
      let targetProjectId = currentProject?.id;
      
      if (!targetProjectId) {
        const docRef = await addDoc(collection(db, 'projects'), {
          name: `Uploads ${new Date().toLocaleDateString()}`,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          models: []
        });
        targetProjectId = docRef.id;
      }

      const modelRef = await addDoc(collection(db, 'models'), {
        project_id: targetProjectId,
        ownerId: user.uid,
        image_url: compressedBase64,
        prompt: 'Uploaded Model',
        gender: 'Unknown',
        metadata: JSON.stringify({ ethnicity: 'Uploaded', gender: 'Model', age: 'Local' }),
        createdAt: serverTimestamp()
      });

      const newModel = { 
        id: modelRef.id, 
        project_id: targetProjectId, 
        image_url: compressedBase64, 
        metadata: JSON.stringify({ ethnicity: 'Uploaded', gender: 'Model', age: 'Local' }) 
      } as any;
      
      setModels([newModel, ...models]);
      setSelectedModel(newModel);
      setStage('stage2');
    };
    reader.readAsDataURL(file);
  };

  const handleStage2Upload = (type: 'model' | 'top' | 'bottom' | 'dress' | 'jacket' | 'shoes' | 'accessories' | 'bag') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      const compressedBase64 = await compressImage(base64);
      
      if (type === 'model') {
        let targetProjectId = currentProject?.id;
        if (!targetProjectId && user) {
          const docRef = await addDoc(collection(db, 'projects'), {
            name: `Uploads ${new Date().toLocaleDateString()}`,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            models: []
          });
          targetProjectId = docRef.id;
        }
        if (targetProjectId && user) {
          const modelRef = await addDoc(collection(db, 'models'), {
            project_id: targetProjectId,
            ownerId: user.uid,
            image_url: compressedBase64,
            prompt: 'Uploaded Model (Stage 2)',
            gender: 'Unknown',
            metadata: JSON.stringify({ ethnicity: 'Uploaded', gender: 'Model', age: 'Local' }),
            createdAt: serverTimestamp()
          });
          const newModel = { 
            id: modelRef.id, 
            project_id: targetProjectId, 
            image_url: compressedBase64, 
            metadata: JSON.stringify({ ethnicity: 'Uploaded', gender: 'Model', age: 'Local' }) 
          } as any;
          setModels([newModel, ...models]);
          setSelectedModel(newModel);
        }
      } else if (type === 'top') {
        setStage2TopWear(compressedBase64);
      } else if (type === 'bottom') {
        setStage2BottomWear(compressedBase64);
      } else if (type === 'dress') {
        setStage2Dress(compressedBase64);
      } else if (type === 'jacket') {
        setStage2Jacket(compressedBase64);
      } else if (type === 'shoes') {
        setStage2Shoes(compressedBase64);
      } else if (type === 'accessories') {
        setStage2Accessories(compressedBase64);
      } else if (type === 'bag') {
        setStage2Bag(compressedBase64);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleError = (err: any) => {
    let errorMessage = err.message || String(err);

    if (errorMessage.startsWith('{')) {
      try {
        const parsed = JSON.parse(errorMessage);
        if (parsed.error?.message) errorMessage = parsed.error.message;
      } catch (e) {}
    }

    const lower = errorMessage.toLowerCase();
    if (lower.includes('authentication required') || lower.includes('401') || lower.includes('sign in')) {
      setError('Please sign in to your account to continue.');
      setShowAuthModal(true);
      return;
    }

    const isQuotaError =
      lower.includes('429') ||
      lower.includes('quota') ||
      lower.includes('resource_exhausted');

    if (isQuotaError) {
      setError(errorMessage);
      return;
    }

    setError(errorMessage || 'An unexpected error occurred.');
  };

  const handleGenerateModel = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const projectId = currentProject?.id || 'studio_collection';
      const rawImageUrl = await generateModelImage({
        ...formData,
        customSize: stage1CustomSize,
        width: stage1CustomWidth,
        height: stage1CustomHeight,
        enableUpscale: false,
        projectId
      });
      const imageUrl = await compressImage(rawImageUrl);
      
      let modelId = `model_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      if (user && db) {
        try {
          const modelRef = await addDoc(collection(db, 'models'), {
            project_id: projectId,
            ownerId: user.uid,
            image_url: imageUrl,
            prompt: formData.customPrompt || '',
            gender: formData.gender,
            metadata: JSON.stringify(formData),
            createdAt: serverTimestamp()
          });
          modelId = modelRef.id;
        } catch (dbErr) {
          console.warn("Firestore save skipped/offline:", dbErr);
        }
      }

      const newModel = { 
        id: modelId, 
        project_id: projectId, 
        image_url: imageUrl, 
        ...formData, 
        metadata: JSON.stringify(formData) 
      } as any;
      
      setModels(prev => [newModel, ...prev]);
      setSelectedModel(newModel);
      setGalleryRefreshTrigger(t => t + 1);
    } catch (err: any) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePoses = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    if (!selectedModel) {
      setError("Please select or generate a model first in Stage 1.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const posePacks: Record<string, string[]> = {
        'Fashion Pose Pack': [
          'Walking forward confidently', 'Side profile looking away', 'Hand on hip, elegant stance', 
          'Sitting on stool, relaxed', 'Arms crossed, bold look', 'Looking over shoulder, mysterious',
          'Dynamic jump, high energy', 'Adjusting glasses/hair', 'Laughing naturally', 'Runway walk, powerful'
        ],
        'Catalog Pose Pack': [
          'Front view, arms at sides', 'Back view, showing details', 'Side view, 45 degree angle',
          'Hands in pockets', 'Holding a bag/accessory', 'Checking watch/phone',
          'Leaning against wall', 'Sitting on floor, legs crossed', 'Walking away from camera', 'Close-up on face/details'
        ],
        'Walking Pose Pack': [
          'Striding forward, motion blur', 'Walking towards camera, smiling', 'Walking away, looking back',
          'Slow walk, thoughtful', 'Fast walk, busy look', 'Walking with hands in pockets',
          'Walking while talking on phone', 'Walking and laughing', 'Walking in rain (implied)', 'Walking up stairs'
        ],
        'Dynamic Pose Pack': [
          'Mid-air jump', 'Spinning around', 'Running towards camera',
          'Dancing, fluid motion', 'Stretching, athletic', 'Squatting, urban style',
          'Leaning forward, intense gaze', 'Reaching for camera', 'Turning quickly', 'Action shot, hair flying'
        ],
        'Editorial Pose Pack': [
          'High fashion, avant-garde', 'Dramatic shadows, moody', 'Lying down, artistic',
          'Vogue style, sharp angles', 'Minimalist, static', 'Shadow play, textured',
          'Extreme close-up, eyes focused', 'Distorted perspective', 'Multiple exposure look', 'Grainy film aesthetic'
        ],
        'Streetwear Pose Pack': [
          'Crouching on street', 'Hoodie up, mysterious', 'Leaning on graffiti wall',
          'Sitting on curb', 'Skateboarding pose', 'Adjusting sneakers',
          'Hands in hoodie pocket', 'Looking down at phone', 'Walking through crosswalk', 'Urban explorer stance'
        ],
        'Lingerie/Swimwear Pose Pack': [
          'Lying on silk sheets', 'Leaning against pool edge', 'Kneeling on sand',
          'Soft lighting, elegant curve', 'Playful splash in water', 'Stretching towards sun',
          'Looking over shoulder, seductive', 'Sitting on sunbed', 'Walking out of ocean', 'Adjusting strap'
        ]
      };
      
      const selectedPack = posePacks[posePack] || posePacks['Fashion Pose Pack'];
      const count = Math.min(parseInt(poseCount), selectedPack.length);
      const selectedPoses = selectedPack.slice(0, count);
      const newPoses: Pose[] = [];
      
      for (let i = 0; i < selectedPoses.length; i++) {
        const poseType = selectedPoses[i];
        if (i > 0) await new Promise(resolve => setTimeout(resolve, 1000));

        try {
          const sourceImage = stage2Results.length > 0 ? stage2Results[0] : selectedModel.image_url;
          const rawImageUrl = await generatePose(
            sourceImage, 
            poseType, 
            poseBackground, 
            poseGender, 
            poseCategory, 
            selectedModel, 
            poseCustomPrompt,
            1,
            false
          );
          const imageUrl = await compressImage(rawImageUrl);
          
          let poseId = `pose_${Date.now()}_${i}`;
          if (user && db) {
            try {
              const poseRef = await addDoc(collection(db, 'poses'), {
                model_id: selectedModel.id,
                ownerId: user.uid,
                image_url: imageUrl,
                pose_type: poseType,
                category: poseCategory,
                createdAt: serverTimestamp()
              });
              poseId = poseRef.id;
            } catch (dbErr) {
              console.warn("Firestore pose save skipped/offline:", dbErr);
            }
          }

          const createdPose: Pose = {
            id: poseId,
            model_id: selectedModel.id,
            image_url: imageUrl,
            pose_type: poseType,
            category: poseCategory,
            createdAt: new Date() as any
          };

          // Progressive Streaming: Immediately display each pose as soon as it renders!
          setPoses(prev => [createdPose, ...prev]);
          setGalleryRefreshTrigger(t => t + 1);
        } catch (poseErr: any) {
          console.error(`Error generating pose "${poseType}":`, poseErr);
          setError(`Pose generation note (${poseType}): ${poseErr.message}`);
        }
      }
    } catch (err: any) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePhotoshoot = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    if (!selectedModel) {
      setError("Please select or generate a model first in Stage 1.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let rawImageUrl;
      if (isDesignerMode) {
        rawImageUrl = await generateDesignerPhotoshoot(
          selectedModel.image_url,
          layers
        );
      } else {
        // Flatten transparency for garments to improve AI segmentation
        const top = stage2TopWear ? await flattenTransparency(stage2TopWear) : null;
        const bottom = stage2BottomWear ? await flattenTransparency(stage2BottomWear) : null;
        const dress = stage2Dress ? await flattenTransparency(stage2Dress) : null;
        const jacket = stage2Jacket ? await flattenTransparency(stage2Jacket) : null;
        const shoes = stage2Shoes ? await flattenTransparency(stage2Shoes) : null;
        const accessories = stage2Accessories ? await flattenTransparency(stage2Accessories) : null;
        const bag = stage2Bag ? await flattenTransparency(stage2Bag) : null;

        let targetW = 896;
        let targetH = 1152;
        if (stage2ResolutionPreset === '896x1152') { targetW = 896; targetH = 1152; }
        else if (stage2ResolutionPreset === '768x1024') { targetW = 768; targetH = 1024; }
        else if (stage2ResolutionPreset === '1024x1024') { targetW = 1024; targetH = 1024; }
        else if (stage2ResolutionPreset === '896x1344') { targetW = 896; targetH = 1344; }
        else if (stage2ResolutionPreset === '1024x1536') { targetW = 1024; targetH = 1536; }
        else if (stage2ResolutionPreset === '1280x720') { targetW = 1280; targetH = 720; }
        else if (stage2ResolutionPreset === '768x1344') { targetW = 768; targetH = 1344; }
        else if (stage2ResolutionPreset === '2400x3200') { targetW = 2400; targetH = 3200; }
        else if (stage2ResolutionPreset === 'custom') { targetW = stage2CustomWidth; targetH = stage2CustomHeight; }

        rawImageUrl = await generatePhotoshoot(
          selectedModel.image_url,
          top,
          bottom,
          dress,
          stage2Prompt,
          selectedModel,
          jacket,
          shoes,
          accessories,
          stage2NegativePrompt,
          targetW,
          targetH,
          bag,
          stage2CustomSize,
          1,
          false
        );
      }
      const imageUrl = await compressImage(rawImageUrl);
      
      addStage2Result(imageUrl);
      setGalleryRefreshTrigger(t => t + 1);
    } catch (err: any) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  };

  // Listeners for models and poses (strictly tenant-scoped by ownerId)
  useEffect(() => {
    if (!user || !currentProject || !['stage1', 'stage2', 'stage3'].includes(stage)) return;
    const q = query(
      collection(db, 'models'),
      where('ownerId', '==', user.uid),
      where('project_id', '==', currentProject.id),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Model));
      setModels(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'models');
    });
    return () => unsubscribe();
  }, [user, currentProject, stage]);

  useEffect(() => {
    if (!user || !selectedModel || !['stage2', 'stage3'].includes(stage)) return;
    const q = query(
      collection(db, 'poses'),
      where('ownerId', '==', user.uid),
      where('model_id', '==', selectedModel.id),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Pose));
      setPoses(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'poses');
    });
    return () => unsubscribe();
  }, [user, selectedModel, stage]);

  const selectProject = async (p: Project) => {
    setCurrentProject(p);
    setSelectedModel(null);
    setStage('stage1');
  };

  const selectModel = async (m: Model) => {
    setSelectedModel(m);
    setStage('stage2');
  };

  const handleDownloadZip = async () => {
    if (!poses.length) return;
    setLoading(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder(`${currentProject?.name || 'Project'}_PosePack`);
      
      const resTag = stage3ExportRes === '4k' ? '_4K' : stage3ExportRes === 'hq' ? '_HD' : '_Normal';
      const ext = isCompressionEnabled ? 'jpg' : 'png';
      const mode = stage3ExportRes === '4k' ? '4k' : stage3ExportRes === 'hq' ? 'hd' : 'normal';

      for (let i = 0; i < poses.length; i++) {
        const pose = poses[i];
        const poseName = pose.pose_type.replace(/\s+/g, '_');
        try {
          const token = await getAuthToken();
          const resp = await fetch('/api/export-image', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              imageSrc: pose.image_url,
              resolution: mode,
              compress: isCompressionEnabled,
              filename: `${poseName}_${i + 1}`
            })
          });

          if (resp.ok) {
            const data = await resp.json();
            const fileBlob = await fetch(data.url).then(r => r.blob());
            folder?.file(data.filename, fileBlob);
            continue;
          }
          throw new Error("Export endpoint failed for pose");
        } catch {
          try {
            const blob = await fetch(pose.image_url).then(r => r.blob());
            folder?.file(`${poseName}_${i + 1}${resTag}.${ext}`, blob);
          } catch {
            const base64Data = pose.image_url.includes(',') ? pose.image_url.split(',')[1] : pose.image_url;
            folder?.file(`${poseName}_${i + 1}${resTag}.${ext}`, base64Data, { base64: true });
          }
        }
      }
      
      const content = await zip.generateAsync({ type: 'blob' });
      saveAs(content, `${currentProject?.name || 'Project'}_Poses_${stage3ExportRes.toUpperCase()}.zip`);
    } catch (err: any) {
      setError("Failed to generate ZIP: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadSingle = async (url: string, filename: string) => {
    await handleExportPhotoshoot(url, filename, stage3ExportRes);
  };

  const handleExportPhotoshoot = async (
    url: string, 
    filename: string, 
    resolution: 'default' | 'hq' | '4k', 
    silent: boolean = false
  ) => {
    if (!silent) setIsExporting(true);
    try {
      const mode = resolution === '4k' ? '4k' : resolution === 'hq' ? 'hd' : 'normal';
      const cleanBase = filename.replace(/\.(png|jpg|jpeg|webp)$/i, '');
      const token = await getAuthToken();
      const res = await fetch('/api/export-image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          imageSrc: url,
          resolution: mode,
          compress: isCompressionEnabled,
          filename: cleanBase
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.url) {
          const downloadUrl = data.url;
          const a = document.createElement('a');
          a.href = downloadUrl;
          a.download = data.filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          return;
        }
      }
      throw new Error("Server export returned invalid status");
    } catch (apiErr) {
      console.warn("Python export service note, falling back to client canvas:", apiErr);
      let blobUrlToRevoke: string | null = null;
      try {
        let resolvedSrc = url;
        if (url.startsWith('/storage/') || url.startsWith('http://') || url.startsWith('https://')) {
          try {
            const res = await fetch(url);
            if (res.ok) {
              const blob = await res.blob();
              resolvedSrc = URL.createObjectURL(blob);
              blobUrlToRevoke = resolvedSrc;
            }
          } catch {
            resolvedSrc = url;
          }
        }

        const img = new Image();
        if (!resolvedSrc.startsWith('blob:') && !resolvedSrc.startsWith('data:')) {
          img.crossOrigin = 'anonymous';
        }
        await new Promise((resolve, reject) => {
          img.onload = () => resolve(true);
          img.onerror = (e) => reject(new Error('Failed to load image for export: ' + e));
          img.src = resolvedSrc;
        });

        let scale = 1;
        if (resolution === 'hq') scale = 2;
        else if (resolution === '4k') scale = 3;

        const targetWidth = Math.round(img.width * scale);
        const targetHeight = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not get canvas context');

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        const mimeType = isCompressionEnabled ? 'image/jpeg' : 'image/png';
        const quality = isCompressionEnabled ? 0.85 : 1.0;
        
        const cleanBase = filename.replace(/\.(png|jpg|jpeg|webp)$/i, '');
        const resTag = resolution === '4k' ? '_4K' : resolution === 'hq' ? '_HD' : '_Normal';
        const ext = isCompressionEnabled ? '.jpg' : '.png';
        const exportFilename = `${cleanBase}${resTag}${ext}`;

        await new Promise<void>((resolve) => {
          canvas.toBlob((blob) => {
            if (blob) {
              saveAs(blob, exportFilename);
            } else {
              const dataUrl = canvas.toDataURL(mimeType, quality);
              saveAs(dataUrl, exportFilename);
            }
            resolve();
          }, mimeType, quality);
        });
      } catch (error: any) {
        console.error('Export error:', error);
        if (!silent) handleError(error);
      } finally {
        if (blobUrlToRevoke) {
          URL.revokeObjectURL(blobUrlToRevoke);
        }
      }
    } finally {
      if (!silent) setIsExporting(false);
    }
  };

  const toggleModelSelection = (id: string) => {
    const newSelected = new Set(selectedModelIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedModelIds(newSelected);
  };

  const handleBulkDownload = async () => {
    if (selectedModelIds.size === 0) return;
    
    setIsExporting(true);
    try {
      const selectedModelsList = models.filter(m => selectedModelIds.has(m.id));
      for (const m of selectedModelsList) {
        await handleExportPhotoshoot(m.image_url, `model_${m.id}.png`, stage1ExportRes, true);
      }
    } catch (error: any) {
      handleError(error);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative bg-white text-neutral-900 selection:bg-neutral-200 selection:text-neutral-900">
      <AntigravityBackground className="fixed inset-0 pointer-events-none z-0" />
      
      <PricingModal 
        isOpen={showPricingModal} 
        onClose={() => setShowPricingModal(false)} 
        onRequireAuth={() => setShowAuthModal(true)}
        currentPlan={userProfile?.plan || 'free'}
      />

      {/* API Settings Modal */}
      <AnimatePresence>
        {showAPISettings && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAPISettings(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-white border border-neutral-300 rounded-[2rem] overflow-hidden shadow-2xl p-8"
            >
              <button 
                onClick={() => setShowAPISettings(false)}
                className="absolute top-6 right-6 p-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-full transition-all z-10"
              >
                <X size={20} />
              </button>

              <div className="space-y-8">
                <div className="text-center">
                  <div className="w-16 h-16 bg-neutral-100 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-neutral-200 shadow-xs">
                    <Settings size={32} className="text-neutral-900" />
                  </div>
                  <h3 className="text-2xl font-display font-bold text-neutral-900 mb-2 tracking-tight">API Settings</h3>
                  <p className="text-neutral-500 text-sm">Configure your AI connection keys</p>
                </div>

                <div className="space-y-6">
                  {/* Subscription Tier Info */}
                  <div className="space-y-3">
                    <label className="text-[10px] font-bold text-neutral-600 uppercase tracking-widest">Workspace Plan</label>
                    <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-xl flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Key size={16} className="text-neutral-900" />
                        <span className="text-xs text-neutral-800 font-medium uppercase">
                          {(userProfile?.plan || 'free')} Plan
                        </span>
                      </div>
                      <button 
                        onClick={() => {
                          setShowAPISettings(false);
                          setShowPricingModal(true);
                        }}
                        className="text-[10px] font-bold text-neutral-900 uppercase tracking-widest hover:underline"
                      >
                        Manage Plan
                      </button>
                    </div>
                  </div>

                  {/* Optional Local Studio Node Settings */}
                  <div className="space-y-4">
                    <div className="h-[1px] bg-neutral-200" />
                    <label className="text-[10px] font-bold text-neutral-600 uppercase tracking-widest">Studio Compute Node (Local Mode)</label>
                    
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <p className="text-[10px] text-neutral-500 uppercase tracking-tighter font-semibold">Endpoint URL</p>
                        <input 
                          type="text"
                          value={localProxyUrl}
                          onChange={(e) => {
                            setLocalProxyUrl(e.target.value);
                            setProxyTestStatus(null);
                          }}
                          placeholder="http://localhost:3000"
                          className="w-full bg-neutral-50 border border-neutral-300 rounded-xl p-3 text-sm text-neutral-900 focus:border-neutral-500 outline-none transition-all font-mono text-xs"
                        />
                        {localProxyUrl && !localProxyUrl.startsWith('https') && window.location.protocol === 'https:' && (
                          <p className="text-[10px] text-amber-600 mt-2 flex items-center gap-1 font-medium">
                            <Shield size={12} />
                            Warning: HTTPS required for remote compute endpoints.
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <p className="text-[10px] text-neutral-500 uppercase tracking-tighter font-semibold">Session Access Key</p>
                        <input 
                          type="password"
                          value={localProxyKey}
                          onChange={(e) => {
                            setLocalProxyKey(e.target.value);
                            setProxyTestStatus(null);
                          }}
                          placeholder="Enter session key (stored in memory/session only)"
                          className="w-full bg-neutral-50 border border-neutral-300 rounded-xl p-3 text-sm text-neutral-900 focus:border-neutral-500 outline-none transition-all font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="pt-2 space-y-3">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        disabled={proxyTestStatus?.loading}
                        className="w-full text-[10px] h-9 border-neutral-300 hover:bg-neutral-100 text-neutral-800"
                        onClick={async () => {
                          setProxyTestStatus({ loading: true, message: 'Testing endpoint...' });
                          try {
                            const baseUrl = (localProxyUrl || 'http://localhost:3000').trim().replace(/\/$/, '');
                            const url = baseUrl.startsWith('http') ? baseUrl : `https://${baseUrl}`;
                            const response = await fetch(`${url}/api/health`);
                            if (response.ok) {
                              setProxyTestStatus({ success: true, loading: false, message: 'Compute node is online & reachable!' });
                            } else {
                              setProxyTestStatus({ success: false, loading: false, message: `Endpoint returned HTTP ${response.status}` });
                            }
                          } catch (err: any) {
                            setProxyTestStatus({ 
                              success: false, 
                              loading: false, 
                              message: `Could not reach endpoint: ${err.message || 'Check connection'}` 
                            });
                          }
                        }}
                      >
                        {proxyTestStatus?.loading ? <Loader2 size={12} className="mr-2 animate-spin" /> : <RefreshCw size={12} className="mr-2" />}
                        Test Endpoint
                      </Button>

                      {proxyTestStatus && !proxyTestStatus.loading && (
                        <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                          proxyTestStatus.success 
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700' 
                            : 'bg-red-50 border-red-200 text-red-700'
                        }`}>
                          <span>{proxyTestStatus.message}</span>
                          <button onClick={() => setProxyTestStatus(null)} className="text-neutral-400 hover:text-neutral-700">
                            <X size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <Button 
                    variant="primary" 
                    className="w-full py-4 font-semibold"
                    onClick={saveAPISettings}
                  >
                    Save & Apply Settings
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
      {/* Hidden image upload input */}
      <input 
        type="file" 
        ref={fileInputRef} 
        className="hidden" 
        accept="image/*" 
        onChange={handleFileUpload} 
      />

      {/* VengeanceUI Luxury Spotlight Navbar */}
      <SpotlightNavbar 
        currentStage={stage}
        onSelectStage={(s) => setStage(s as any)}
        onOpenGpuModal={() => setIsGpuModalOpen(true)}
        onOpenGallery={() => setIsGalleryOpen(true)}
        galleryCount={galleryCount}
        engineMode={genMode}
        onToggleEngine={toggleGenMode}
        user={user}
        onOpenAuth={() => setShowAuthModal(true)}
        onSignOut={handleLogout}
      />

      {/* Live GPU Hardware Telemetry & Switcher */}
      <GpuTelemetryModal 
        isOpen={isGpuModalOpen}
        onClose={() => setIsGpuModalOpen(false)}
        onModeChange={(mode) => setGenMode(mode)}
      />

      {/* Studio Media Library & Local Storage Browser */}
      <StudioMediaGallery 
        isOpen={isGalleryOpen}
        onClose={() => setIsGalleryOpen(false)}
        onSelectAsModel={handleSelectFromGallery}
        refreshTrigger={galleryRefreshTrigger}
      />

      {/* High-Performance Universal Media Review Modal (Zoom, Fullscreen, Pan, Carousel, Independent Upscale) */}
      <MediaReviewModal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        items={reviewItems}
        initialIndex={reviewInitialIndex}
        onDownload={(item) => {
          if (item?.url) {
            handleExportPhotoshoot(item.url, `media_review_${Date.now()}.png`, 'hq');
          }
        }}
      />

      <main className="flex-grow max-w-7xl w-full mx-auto px-6 py-12 relative z-10">
        <AnimatePresence mode="wait">
          {authLoading ? (
            <div className="min-h-[60vh] flex items-center justify-center">
              <Loader2 className="animate-spin text-neutral-800" size={48} />
            </div>
          ) : userProfile?.status === 'blocked' ? (
            <motion.div
              key="blocked"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <BlockedScreen onLogout={handleLogout} />
            </motion.div>
          ) : !user && stage === 'admin' ? (
            <motion.div
              key="auth-required"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <LoginScreen />
            </motion.div>
          ) : (
            <>
              {user && user.email && !user.emailVerified && user.providerData.some((p) => p.providerId === 'password') && (
                <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-amber-900 font-medium">
                    <Info size={16} className="text-amber-700 shrink-0" />
                    <span>
                      Please verify your email address (<strong>{user.email}</strong>) to unlock studio generation and billing features.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {verificationSentMsg && (
                      <span className="text-[11px] font-semibold text-emerald-700">{verificationSentMsg}</span>
                    )}
                    <button
                      onClick={async () => {
                        try {
                          await resendVerificationEmail();
                          setVerificationSentMsg('Verification link sent!');
                        } catch (e: any) {
                          setError(e.message);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-900 text-white text-xs font-bold hover:bg-amber-800 transition-colors"
                    >
                      Resend Email
                    </button>
                  </div>
                </div>
              )}
              {stage === 'landing' && (
            <motion.div 
              key="landing"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-12"
            >
              <div className="max-w-3xl">
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 }}
                  className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 text-[10px] font-mono font-bold uppercase tracking-widest mb-6"
                >
                  <Sparkles size={12} className="text-neutral-600" /> Next-Gen Fashion AI Studio
                </motion.div>
                <h1 className="text-5xl sm:text-7xl font-display font-extrabold leading-[1.08] mb-6 tracking-tight text-neutral-900">
                  The Future of <br />
                  <span className="text-neutral-900">Fashion </span>
                  <FlipWords words={["Photoshoots", "Runway Video", "3D Mesh Drape", "Catalog Lookbooks"]} className="text-neutral-900 font-extrabold underline decoration-neutral-300" />
                </h1>
                <p className="text-base sm:text-lg text-neutral-600 mb-8 leading-relaxed max-w-xl">
                  Generate ultra-realistic human models, multi-pose catalog sets, and cinematic runway video. Powered by our Enterprise Studio Inference Pipeline and Cloud API.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <GenerateButton 
                    onClick={() => {
                      if (!user) {
                        setStage('stage1');
                      } else {
                        setShowNewProjectModal(true);
                      }
                    }} 
                  />
                  <AnimatedButton 
                    onClick={() => setIsGpuModalOpen(true)}
                  >
                    <Cpu size={16} className="text-neutral-700 mr-2" /> GPU Diagnostics
                  </AnimatedButton>
                  <button 
                    onClick={() => fileInputRef.current?.click()} 
                    className="px-5 py-2.5 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-mono font-medium tracking-wide transition-colors shadow-sm"
                  >
                    Upload Image
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
                {[
                  { stageId: 'stage1', title: "01 Model Gen", desc: "Synthesize high-fashion human models with prompt or custom styling.", icon: User, badge: BRANDING.engines.modelGeneratorBadge },
                  { stageId: 'stage2', title: "02 Photoshoot", desc: "Combine human models with garments using neural segmentation.", icon: Camera, badge: "Photoshoot" },
                  { stageId: 'stage3', title: "03 Pose Pack", desc: "Extract and transfer professional runway and catalog poses.", icon: Layers, badge: "Pose Pack" },
                  { stageId: 'stage4', title: "04 Social Ad", desc: "Transform static photos into high-converting video and ad assets.", icon: Zap, badge: "Ad Motion" },
                  { stageId: 'stage5', title: "05 3D Runway", desc: "Cinematic runway video & interactive 3D cloth wireframes.", icon: Video, badge: BRANDING.engines.videoEngineBadge },
                ].map((s) => (
                  <MeteorImpactBorder key={s.stageId} borderRadius="1.5rem" className="h-full">
                    <motion.div 
                      whileHover={{ y: -3 }}
                      onClick={() => setStage(s.stageId as any)}
                      className="p-6 h-full flex flex-col justify-between space-y-4 group cursor-pointer bg-white transition-all rounded-[calc(1.5rem-1.5px)]"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-neutral-100 text-neutral-800 group-hover:bg-neutral-900 group-hover:text-white transition-colors duration-300">
                          <s.icon size={22} />
                        </div>
                        <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 border border-neutral-200 uppercase">
                          {s.badge}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="text-base font-bold text-neutral-900 group-hover:text-neutral-950 transition-colors">
                          {s.title}
                        </h3>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                          {s.desc}
                        </p>
                      </div>
                    </motion.div>
                  </MeteorImpactBorder>
                ))}
              </div>

              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <h3 className="col-header text-xs text-neutral-500">Recent Projects</h3>
                    {projects.length > 0 && (
                      <button 
                        onClick={handleClearAllProjects}
                        className={`text-[10px] font-bold uppercase tracking-widest transition-all flex items-center gap-1 ${confirmClear === 'all_projects' ? 'text-red-500' : 'text-neutral-400 hover:text-red-500'}`}
                      >
                        <Trash2 size={10} /> {confirmClear === 'all_projects' ? 'Confirm Clear All?' : 'Clear All'}
                      </button>
                    )}
                  </div>
                  <div className="h-px flex-1 bg-neutral-200 mx-6" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {projects.map(p => (
                    <motion.div 
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      key={p.id} 
                      onClick={() => selectProject(p)}
                      className="p-6 bg-white border border-neutral-200 rounded-3xl shadow-sm hover:shadow-md hover:border-neutral-300 cursor-pointer group relative transition-all"
                    >
                      <div className="flex justify-between items-start mb-6">
                        <div className="w-10 h-10 bg-neutral-100 rounded-xl flex items-center justify-center text-neutral-600 group-hover:bg-neutral-900 group-hover:text-white transition-all duration-300">
                          <ImageIcon size={20} />
                        </div>
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={(e) => handleDeleteProject(e, p.id)}
                            className={`p-1.5 rounded-lg transition-all opacity-0 group-hover:opacity-100 ${confirmClear === `project_${p.id}` ? 'bg-red-500 text-white opacity-100' : 'text-neutral-400 hover:text-red-500 hover:bg-red-50'}`}
                          >
                            {confirmClear === `project_${p.id}` ? <Trash2 size={14} /> : <X size={14} />}
                          </button>
                          <ChevronRight size={16} className="text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-1 transition-all" />
                        </div>
                      </div>
                      <h4 className="text-base font-bold truncate text-neutral-900">{p.name}</h4>
                      <p className="text-[10px] text-neutral-500 mt-2 font-mono uppercase tracking-wider">
                        {p.createdAt?.toDate ? p.createdAt.toDate().toLocaleDateString() : 'Recent'}
                      </p>
                    </motion.div>
                  ))}
                  <motion.button 
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setShowNewProjectModal(true)}
                    className="p-6 border-2 border-dashed border-neutral-300 rounded-3xl flex flex-col items-center justify-center gap-3 hover:border-neutral-500 hover:bg-neutral-50 transition-all group bg-white"
                  >
                    <Plus size={24} className="text-neutral-400 group-hover:text-neutral-900 transition-all" />
                    <span className="text-[10px] font-bold text-neutral-600 group-hover:text-neutral-900 uppercase tracking-widest font-mono">New Project</span>
                  </motion.button>
                </div>
              </div>
            </motion.div>
          )}

          {stage === 'stage4' && (
            <motion.div 
              key="stage4"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-12"
            >
              <div className="text-center space-y-4 max-w-2xl mx-auto">
                <h2 className="text-5xl font-display font-bold text-neutral-900 tracking-tight">Social Media Ad Generator</h2>
                <p className="text-neutral-600 font-medium">Transform your fashion photos into high-converting social media ads with AI-powered motion and overlays.</p>
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-widest">
                  <Zap size={12} /> Social Media Ad Synthesis Enabled
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-4 space-y-8">
                  <div className="ai-card p-8 space-y-6">
                    <div className="space-y-4">
                      <label className="col-header">Generation Mode</label>
                      <div className="flex bg-neutral-100 border border-neutral-200 rounded-xl p-1">
                        <button 
                          onClick={() => {
                            setStage4Mode('fashion');
                            updateStage4Prompt({ mode: 'fashion' });
                          }}
                          className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${stage4Mode === 'fashion' ? 'bg-white text-neutral-950 shadow-xs' : 'text-neutral-500 hover:text-neutral-900'}`}
                        >
                          FASHION MODE
                        </button>
                        <button 
                          onClick={() => {
                            setStage4Mode('normal');
                            updateStage4Prompt({ mode: 'normal' });
                          }}
                          className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${stage4Mode === 'normal' ? 'bg-white text-neutral-950 shadow-xs' : 'text-neutral-500 hover:text-neutral-900'}`}
                        >
                          NORMAL MODE
                        </button>
                      </div>
                    </div>

                    {stage4Mode === 'fashion' && (
                      <>
                        <Input 
                          label="Category" 
                          value={stage4Category} 
                          onChange={(v: string) => {
                            setStage4Category(v);
                            updateStage4Prompt({ category: v });
                          }}
                          options={['Dress', 'Suit', 'Streetwear', 'Luxury', 'Accessory', 'Footwear']}
                        />
                        <Input 
                          label="Style Preset" 
                          value={stage4Style} 
                          onChange={(v: string) => {
                            setStage4Style(v);
                            updateStage4Prompt({ style: v });
                          }}
                          options={['Luxury', 'Runway', 'Studio', 'Editorial', 'Cinematic']}
                        />
                      </>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                      <Input 
                        label="Resolution" 
                        value={stage4Resolution} 
                        onChange={setStage4Resolution}
                        options={['1080p', '4K']}
                      />
                      <Input 
                        label="Duration" 
                        value={stage4Duration.toString()} 
                        onChange={(v: string) => setStage4Duration(parseInt(v))}
                        options={['5', '10', '15']}
                      />
                    </div>

                    <div className="space-y-4 pt-4">
                      <Button 
                        className="w-full h-14 gap-2" 
                        disabled={stage4Loading || !stage4Image}
                        onClick={handleGenerateVideo}
                      >
                        {stage4Loading ? <Loader2 className="animate-spin" /> : <Zap size={20} />}
                        Generate Video
                      </Button>
                      <Button 
                        variant="secondary" 
                        className="w-full h-14"
                        onClick={() => setStage('landing')}
                      >
                        Back to Dashboard
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="ai-card p-4 aspect-[3/4] relative group overflow-hidden border border-neutral-200">
                      {stage4Image ? (
                        <>
                          <img src={stage4Image} className="w-full h-full object-cover rounded-2xl" />
                          <div className="absolute inset-0 bg-neutral-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Button variant="secondary" onClick={() => setStage4Image(null)}>Replace Image</Button>
                          </div>
                        </>
                      ) : (
                        <div className="w-full h-full flex flex-col justify-between p-2">
                          <label className="flex-1 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-neutral-100/70 transition-colors rounded-2xl border-2 border-dashed border-neutral-300 bg-neutral-50/60 p-4">
                            <Upload size={36} className="text-neutral-400" />
                            <span className="col-header text-neutral-600">Upload Source Image</span>
                            <span className="text-[10px] text-neutral-400">PNG or JPG up to 15MB</span>
                            <input type="file" className="hidden" accept="image/*" onChange={handleStage4Upload} />
                          </label>

                          <div className="pt-3 space-y-2">
                            {selectedModel && (
                              <button 
                                type="button"
                                onClick={() => handleSelectImageForStage4(selectedModel.image_url)}
                                className="w-full py-2 px-3 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 flex items-center justify-between transition-colors shadow-2xs"
                              >
                                <span>Use Active Model</span>
                                <span className="text-[10px] font-mono text-neutral-500">{selectedModel.gender}</span>
                              </button>
                            )}
                            {stage2Results.length > 0 && (
                              <button 
                                type="button"
                                onClick={() => handleSelectImageForStage4(stage2Results[0])}
                                className="w-full py-2 px-3 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-800 flex items-center justify-between transition-colors shadow-2xs"
                              >
                                <span>Use Latest Photoshoot</span>
                                <span className="text-[10px] font-mono text-neutral-500">Virtual Try-On</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="ai-card p-4 aspect-[3/4] relative bg-neutral-900 flex items-center justify-center overflow-hidden rounded-3xl border border-neutral-200">
                      {stage4VideoUrl ? (
                        <div className="w-full h-full flex flex-col justify-between">
                          <video 
                            key={stage4VideoUrl}
                            src={stage4VideoUrl} 
                            controls 
                            autoPlay 
                            muted
                            playsInline
                            loop 
                            preload="auto"
                            className="w-full flex-1 object-cover rounded-2xl shadow-2xl"
                          />
                          <div className="pt-3 flex justify-between items-center gap-2">
                            <span className="text-[10px] font-mono text-neutral-400">1080p // Ad Ready</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openReviewModal([{ url: stage4VideoUrl, type: 'video', title: 'Cinematic AI Social Ad', subtitle: stage4Prompt || 'Generated Video' }], 0)}
                                className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-xs font-bold font-mono flex items-center gap-1.5 transition-colors border border-neutral-700 shadow-sm"
                              >
                                <Maximize2 size={13} /> Review
                              </button>
                              <a
                                href={stage4VideoUrl}
                                download={`vpai_social_ad_${Date.now()}.mp4`}
                                className="px-3 py-1.5 bg-white hover:bg-neutral-100 text-neutral-900 rounded-lg text-xs font-bold font-mono flex items-center gap-1.5 transition-colors shadow-sm"
                              >
                                <Download size={13} /> Download Video
                              </a>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center space-y-4">
                          <div className="w-20 h-20 bg-neutral-800 rounded-full flex items-center justify-center mx-auto border border-neutral-700">
                            <Zap size={32} className="text-neutral-400" />
                          </div>
                          <p className="col-header text-neutral-400">Video Preview Output</p>
                        </div>
                      )}
                      {stage4Loading && (
                        <div className="absolute inset-0 bg-neutral-900/90 backdrop-blur-sm flex flex-col items-center justify-center gap-6 z-20">
                          <div className="relative">
                            <div className="w-24 h-24 border-4 border-neutral-700 rounded-full animate-spin border-t-white shadow-lg" />
                            <Sparkles className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white animate-pulse" size={32} />
                          </div>
                          <div className="text-center space-y-2">
                            <p className="text-xl font-display font-bold text-white animate-pulse">AI Matching Cinematic Video...</p>
                            <p className="text-xs text-neutral-400 uppercase tracking-[0.3em] font-mono">Analyzing Material & Lighting</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="ai-card p-8 space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-bold flex items-center gap-2 text-neutral-900">
                        <Sparkles className="text-neutral-900" size={20} />
                        AI Video Prompt
                      </h3>
                      <Button 
                        variant="ghost" 
                        className="text-[10px] uppercase tracking-widest text-neutral-500 hover:text-neutral-900"
                        onClick={() => setStage4Prompt('')}
                      >
                        Reset Prompt
                      </Button>
                    </div>
                    <textarea 
                      value={stage4Prompt}
                      onChange={(e) => setStage4Prompt(e.target.value)}
                      placeholder="AI will generate a prompt based on your image..."
                      className="w-full h-40 bg-neutral-50 border border-neutral-300 rounded-2xl p-6 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 transition-all resize-none leading-relaxed"
                    />
                    {stage4Analysis && (
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(stage4Analysis).map(([key, value]: [string, any]) => (
                          <div key={key} className="px-3 py-1 bg-neutral-100 border border-neutral-200 rounded-full flex items-center gap-2">
                            <span className="text-[9px] font-bold uppercase text-neutral-500 font-mono">{key}:</span>
                            <span className="text-[10px] text-neutral-800 font-medium">{value}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {stage4History.length > 0 && (
                <div className="space-y-8 pt-12">
                  <div className="flex items-center justify-between">
                    <h3 className="col-header text-sm text-neutral-600">Generation History</h3>
                    <div className="h-px flex-1 bg-neutral-200 mx-6" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {stage4History.filter(item => item.videoUrl || item.sourceImage).map((item) => (
                      <div key={item.id} className="ai-card overflow-hidden group border border-neutral-200">
                        <div className="aspect-video relative bg-neutral-900 flex items-center justify-center">
                          {item.videoUrl ? (
                            <video 
                              key={item.videoUrl}
                              src={item.videoUrl} 
                              poster={item.sourceImage}
                              muted
                              playsInline
                              className="w-full h-full object-cover" 
                            />
                          ) : item.sourceImage ? (
                            <img 
                              src={item.sourceImage} 
                              alt={item.prompt || "Video thumbnail"}
                              className="w-full h-full object-cover opacity-80" 
                            />
                          ) : null}
                          <div className="absolute inset-0 bg-neutral-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                            <Button 
                              variant="secondary" 
                              className="p-2 bg-white text-neutral-900 hover:bg-neutral-100 shadow-md"
                              onClick={() => openReviewModal([{ url: item.videoUrl || item.sourceImage, type: item.videoUrl ? 'video' : 'image', title: 'Video History', subtitle: item.prompt || 'Generated Video' }], 0)}
                            >
                              <Maximize2 size={16} />
                            </Button>
                            {item.videoUrl && (
                              <Button variant="secondary" className="p-2" onClick={() => setStage4VideoUrl(item.videoUrl)}>
                                <RefreshCw size={16} />
                              </Button>
                            )}
                            {item.videoUrl && (
                              <a href={item.videoUrl} download className="p-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg shadow-sm">
                                <Download size={16} />
                              </a>
                            )}
                          </div>
                        </div>
                        <div className="p-4 bg-white">
                          <p className="text-[10px] text-neutral-500 uppercase tracking-wider mb-1 font-mono">{item.mode} Mode</p>
                          <p className="text-xs text-neutral-700 line-clamp-2 italic">"{item.prompt}"</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {stage === 'stage1' && (
            <motion.div 
              key="stage1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10"
            >
              {!currentProject ? (
                <div className="lg:col-span-12 flex flex-col items-center justify-center py-20 space-y-6 ai-card bg-neutral-50 border border-neutral-200">
                  <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center border border-neutral-200 shadow-xs">
                    <Layers size={32} className="text-neutral-400" />
                  </div>
                  <div className="text-center space-y-2">
                    <h3 className="text-2xl font-bold text-neutral-900">No Project Selected</h3>
                    <p className="text-neutral-500">Please select an existing project or create a new one to start generating models.</p>
                  </div>
                  <Button onClick={() => setShowNewProjectModal(true)}>Create New Project</Button>
                </div>
              ) : (
                <>
                  <div className="lg:col-span-4 space-y-8">
                <div className="space-y-2">
                  <h2 className="text-4xl font-display font-bold text-neutral-900 tracking-tight">Model Generator</h2>
                  <p className="text-sm text-neutral-500">Define your ideal fashion model parameters.</p>
                </div>

                <div className="space-y-6 ai-card p-8">
                  <div className="grid grid-cols-2 gap-4">
                    <Input 
                      label="Gender" 
                      value={formData.gender} 
                      onChange={(v: string) => {
                        let newClothing = formData.clothing;
                        let newBodyType = (BODY_TYPE_OPTIONS[v] || BODY_TYPE_OPTIONS['Female'])[0];
                        let newHair = (HAIR_STYLE_OPTIONS[v] || HAIR_STYLE_OPTIONS['Female'])[0];
                        let newFace = (FACE_DETAILS_OPTIONS[v] || FACE_DETAILS_OPTIONS['Female'])[0];
                        let newFacialHair = formData.facialHair;

                        if (v === 'Female') {
                          newClothing = 'Minimalist white Bra and Panty';
                        } else if (v === 'Male') {
                          newClothing = 'Minimalist white fitted sleeveless Tshirt and Panty';
                          newFacialHair = 'Designer Stubble';
                        } else if (v === 'Non-binary') {
                          newClothing = 'Minimalist monochrome unisex loungewear';
                        }

                        setFormData({
                          ...formData, 
                          gender: v, 
                          clothing: newClothing,
                          bodyType: newBodyType,
                          hairStyle: newHair,
                          faceDetails: newFace,
                          facialHair: newFacialHair
                        });
                      }} 
                      options={['Female', 'Male', 'Non-binary']}
                    />
                    <Input 
                      label="Age" 
                      value={formData.age} 
                      onChange={(v: string) => setFormData({...formData, age: v})} 
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <Input 
                      label="Ethnicity" 
                      value={formData.ethnicity} 
                      onChange={(v: string) => setFormData({...formData, ethnicity: v})} 
                      options={['Caucasian', 'African', 'Asian', 'Hispanic', 'Middle Eastern', 'South Asian', 'Mixed']}
                    />
                    <Input 
                      label="Skin Color" 
                      value={formData.skinColor} 
                      onChange={(v: string) => setFormData({...formData, skinColor: v})} 
                      options={SKIN_COLOR_OPTIONS}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <Input 
                      label="Body Type" 
                      value={formData.bodyType} 
                      onChange={(v: string) => setFormData({...formData, bodyType: v})} 
                      options={BODY_TYPE_OPTIONS[formData.gender] || BODY_TYPE_OPTIONS['Female']}
                    />
                    <Input 
                      label="Hair Style" 
                      value={formData.hairStyle} 
                      onChange={(v: string) => setFormData({...formData, hairStyle: v})} 
                      options={HAIR_STYLE_OPTIONS[formData.gender] || HAIR_STYLE_OPTIONS['Female']}
                    />
                  </div>
                  <div className={`grid ${formData.gender === 'Male' ? 'grid-cols-2' : 'grid-cols-2'} gap-4`}>
                    <Input 
                      label="Face Details" 
                      value={formData.faceDetails} 
                      onChange={(v: string) => setFormData({...formData, faceDetails: v})} 
                      options={FACE_DETAILS_OPTIONS[formData.gender] || FACE_DETAILS_OPTIONS['Female']}
                    />
                    {formData.gender === 'Male' ? (
                      <Input 
                        label="Facial Hair & Stubble" 
                        value={formData.facialHair || 'Clean Shaven'} 
                        onChange={(v: string) => setFormData({...formData, facialHair: v})} 
                        options={FACIAL_HAIR_OPTIONS}
                      />
                    ) : (
                      <Input 
                        label="Face Expression" 
                        value={formData.faceExpression} 
                        onChange={(v: string) => setFormData({...formData, faceExpression: v})} 
                        options={['Neutral', 'Gentle smile', 'Fierce gaze', 'Laughing', 'Pensive', 'Smirking']}
                      />
                    )}
                  </div>
                  {formData.gender === 'Male' && (
                    <div className="grid grid-cols-1 gap-4">
                      <Input 
                        label="Face Expression" 
                        value={formData.faceExpression} 
                        onChange={(v: string) => setFormData({...formData, faceExpression: v})} 
                        options={['Neutral', 'Gentle smile', 'Fierce gaze', 'Laughing', 'Pensive', 'Smirking']}
                      />
                    </div>
                  )}
                  <Input 
                    label="Clothing Style" 
                    value={formData.clothing} 
                    onChange={(v: string) => setFormData({...formData, clothing: v})} 
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <Input 
                      label="Lighting" 
                      value={formData.lighting} 
                      onChange={(v: string) => setFormData({...formData, lighting: v})} 
                      options={['Studio softbox', 'Natural sunlight', 'Dramatic noir', 'Neon city', 'Golden hour']}
                    />
                    <Input 
                      label="Mood" 
                      value={formData.mood} 
                      onChange={(v: string) => setFormData({...formData, mood: v})} 
                      options={['Neutral', 'Happy', 'Serious', 'Confident', 'Dreamy', 'Energetic']}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <Input 
                      label="Camera Angle" 
                      value={formData.cameraAngle} 
                      onChange={(v: string) => setFormData({...formData, cameraAngle: v})} 
                      options={['Full body shot', 'Medium shot', 'Close-up portrait', 'Low angle', 'High angle', 'Dutch angle']}
                    />
                    <Input 
                      label="Background" 
                      value={formData.background} 
                      onChange={(v: string) => setFormData({...formData, background: v})} 
                      options={['Studio white background', 'Urban street', 'Nature/Forest', 'Minimalist concrete', 'Luxury interior', 'Beach']}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <Input 
                      label="Foot Type" 
                      value={formData.footType} 
                      onChange={(v: string) => setFormData({...formData, footType: v})} 
                      options={FOOT_TYPE_OPTIONS}
                    />
                    <Input 
                      label="Footwear Type" 
                      value={formData.footwearType} 
                      onChange={(v: string) => setFormData({...formData, footwearType: v})} 
                      options={FOOTWEAR_TYPE_OPTIONS}
                    />
                  </div>
                  
                  {/* Custom Size Control */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3.5 bg-neutral-50 border border-neutral-200 rounded-2xl shadow-2xs">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="col-header">Custom Size</p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${stage1CustomSize ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-600'}`}>
                            {stage1CustomSize ? 'ON' : 'OFF'}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-500">
                          {stage1CustomSize 
                            ? "Renders model with custom dimensions via EmptyLatentImage" 
                            : "Standard 896 × 1152 (Portrait 3:4 High Fashion Editorial)"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStage1CustomSize(!stage1CustomSize)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          stage1CustomSize ? 'bg-neutral-900' : 'bg-neutral-300'
                        }`}
                        role="switch"
                        aria-checked={stage1CustomSize}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                            stage1CustomSize ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {stage1CustomSize && (
                      <div className="space-y-2.5 p-3.5 bg-neutral-50 border border-neutral-200 rounded-2xl animate-in fade-in duration-200 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-neutral-700">Dimensions Preset</label>
                          <span className="text-[10px] font-mono text-neutral-500 font-bold">
                            {stage1ResolutionPreset === 'custom' ? `${stage1CustomWidth} x ${stage1CustomHeight}` : stage1ResolutionPreset}
                          </span>
                        </div>
                        <div className="relative">
                          <select 
                            value={stage1ResolutionPreset}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStage1ResolutionPreset(val);
                              if (val === '896x1152') { setStage1CustomWidth(896); setStage1CustomHeight(1152); }
                              else if (val === '768x1024') { setStage1CustomWidth(768); setStage1CustomHeight(1024); }
                              else if (val === '1024x1024') { setStage1CustomWidth(1024); setStage1CustomHeight(1024); }
                              else if (val === '896x1344') { setStage1CustomWidth(896); setStage1CustomHeight(1344); }
                              else if (val === '1024x1536') { setStage1CustomWidth(1024); setStage1CustomHeight(1536); }
                              else if (val === '1280x720') { setStage1CustomWidth(1280); setStage1CustomHeight(720); }
                              else if (val === '768x1344') { setStage1CustomWidth(768); setStage1CustomHeight(1344); }
                              else if (val === '2400x3200') { setStage1CustomWidth(2400); setStage1CustomHeight(3200); }
                            }}
                            className="w-full bg-white hover:bg-neutral-50 border border-neutral-300 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 text-neutral-900 font-medium transition-all appearance-none cursor-pointer pr-10 shadow-xs text-xs"
                          >
                            <option value="896x1152">896 x 1152 (Portrait 3:4 - High Fashion Editorial)</option>
                            <option value="768x1024">768 x 1024 (Classic Portrait 3:4 - Studio Catalog)</option>
                            <option value="1024x1024">1024 x 1024 (Square 1:1 - Instagram & Social Feed)</option>
                            <option value="896x1344">896 x 1344 (Full Length 2:3 - Runway Lookbook)</option>
                            <option value="1024x1536">1024 x 1536 (Full Length 2:3 - High Resolution)</option>
                            <option value="1280x720">1280 x 720 (Landscape 16:9 - Campaign Banner)</option>
                            <option value="768x1344">768 x 1344 (Mobile 9:16 - Stories & Reels)</option>
                            <option value="2400x3200">2400 x 3200 (Ultra HD 3:4 - Auto-Enhanced)</option>
                            <option value="custom">Custom Dimensions (Width x Height)</option>
                          </select>
                          <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500">
                            <ChevronDown size={14} />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-neutral-500">Width (px)</label>
                            <input
                              type="number"
                              min={256}
                              max={3840}
                              step={32}
                              value={stage1CustomWidth}
                              onChange={(e) => {
                                setStage1CustomWidth(parseInt(e.target.value) || 896);
                                setStage1ResolutionPreset('custom');
                              }}
                              className="w-full bg-white border border-neutral-300 rounded-xl px-3 py-1.5 text-xs text-neutral-900 font-mono focus:outline-none focus:ring-2 focus:ring-neutral-900/20 shadow-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-neutral-500">Height (px)</label>
                            <input
                              type="number"
                              min={256}
                              max={3840}
                              step={32}
                              value={stage1CustomHeight}
                              onChange={(e) => {
                                setStage1CustomHeight(parseInt(e.target.value) || 1152);
                                setStage1ResolutionPreset('custom');
                              }}
                              className="w-full bg-white border border-neutral-300 rounded-xl px-3 py-1.5 text-xs text-neutral-900 font-mono focus:outline-none focus:ring-2 focus:ring-neutral-900/20 shadow-xs"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  
                  <div className="pt-4 space-y-3">
                    <Button 
                      onClick={handleGenerateModel} 
                      disabled={loading}
                      className="w-full h-14 text-lg"
                    >
                      {loading ? <Loader2 className="animate-spin" /> : <Sparkles size={20} />}
                      Generate Model
                    </Button>
                    <div className="flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-neutral-500 font-mono">
                      <div className={`w-1.5 h-1.5 rounded-full ${genMode === 'local' ? 'bg-emerald-500' : 'bg-neutral-900'}`} />
                      Using {genMode === 'local' ? 'Local PC Mode' : 'Cloud Mode'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8 space-y-8">
                <div className="flex items-center justify-between">
                  <h3 className="col-header">Generated Models</h3>
                  <div className="flex gap-4 items-center">
                    <div className="flex items-center gap-3 bg-neutral-100/90 px-3 py-1.5 rounded-xl border border-neutral-200 shadow-xs">
                      <span className="text-[10px] text-neutral-600 uppercase tracking-widest font-bold">Export Quality:</span>
                      <div className="flex bg-neutral-200/80 rounded-lg p-0.5">
                        <button 
                          onClick={() => setStage1ExportRes('default')}
                          className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${stage1ExportRes === 'default' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                        >
                          NORMAL
                        </button>
                        <button 
                          onClick={() => setStage1ExportRes('hq')}
                          className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${stage1ExportRes === 'hq' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                        >
                          HD
                        </button>
                        <button 
                          onClick={() => setStage1ExportRes('4k')}
                          className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${stage1ExportRes === '4k' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                        >
                          4K
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 bg-neutral-100/90 px-3 py-1.5 rounded-xl border border-neutral-200 shadow-xs">
                      <span className="text-[10px] text-neutral-600 uppercase tracking-widest font-bold">Compressed:</span>
                      <div className="flex bg-neutral-200/80 rounded-lg p-0.5">
                        <button 
                          onClick={() => setIsCompressionEnabled(true)}
                          className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${isCompressionEnabled ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                        >
                          ON
                        </button>
                        <button 
                          onClick={() => setIsCompressionEnabled(false)}
                          className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${!isCompressionEnabled ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                        >
                          OFF
                        </button>
                      </div>
                    </div>

                    <div className="flex bg-neutral-100 rounded-lg p-1 border border-neutral-200 shadow-xs">
                      <button 
                        onClick={() => {
                          if (selectedModelIds.size === models.length) {
                            setSelectedModelIds(new Set());
                          } else {
                            setSelectedModelIds(new Set(models.map(m => m.id)));
                          }
                        }}
                        className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${selectedModelIds.size === models.length && models.length > 0 ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:text-neutral-900'}`}
                      >
                        {selectedModelIds.size === models.length && models.length > 0 ? 'DESELECT ALL' : 'SELECT ALL'}
                      </button>
                    </div>

                    <Button 
                      variant="secondary" 
                      className="py-2 px-4 text-xs bg-neutral-900 text-white hover:bg-neutral-800 select-none shadow-xs"
                      onClick={handleBulkDownload}
                      disabled={selectedModelIds.size === 0 || isExporting}
                    >
                      {isExporting ? <Loader2 size={14} className="animate-spin mr-2" /> : <Download size={14} className="mr-2" />}
                      {isExporting ? 'Exporting...' : `Download Selected (${selectedModelIds.size})`}
                    </Button>

                    <div className="flex gap-3">
                    {models.length > 0 && (
                      <Button 
                        variant="secondary" 
                        className={`py-2 px-6 text-sm border-red-200 transition-all ${confirmClear === 'models' ? 'bg-red-500 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}
                        onClick={handleClearModels}
                      >
                        <Trash2 size={14} /> {confirmClear === 'models' ? 'Confirm Clear?' : 'Clear Images'}
                      </Button>
                    )}
                    <Button 
                      variant="secondary" 
                      className="py-2 px-6 text-sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Upload Local
                    </Button>
                    <Button variant="secondary" className="py-2 px-6 text-sm" onClick={() => setStage('landing')}>Back</Button>
                  </div>
                </div>
              </div>

              {error && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-6 bg-red-50 border border-red-200 text-red-700 rounded-3xl text-sm flex flex-col gap-4 shadow-sm"
                  >
                    <div className="flex gap-3 items-center">
                      <div className="w-8 h-8 bg-red-200 rounded-full flex items-center justify-center font-bold text-red-800">!</div>
                      <p className="font-medium">{error}</p>
                    </div>
                    <div className="flex gap-3">
                      <Button 
                        variant="secondary" 
                        className="py-2 px-4 text-xs bg-white border-red-300 text-red-700 hover:bg-red-50" 
                        onClick={handleGenerateModel}
                      >
                        <RefreshCw size={14} /> Retry
                      </Button>
                    </div>
                  </motion.div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {loading && !selectedModel && (
                    <div className="aspect-[3/4] ai-card flex flex-col items-center justify-center gap-6 animate-pulse">
                      <div className="ai-scan-line" />
                      <div className="relative">
                        <Loader2 className="animate-spin text-neutral-900" size={48} />
                        <Sparkles className="absolute -top-2 -right-2 text-neutral-600 animate-bounce" size={20} />
                      </div>
                      <p className="col-header text-neutral-900 font-bold animate-pulse">Synthesizing Model in Studio Engine...</p>
                    </div>
                  )}
                  
                  {models.map((m, idx) => {
                    let ethnicity = 'Fashion';
                    let gender = 'Model';
                    try {
                      const meta = JSON.parse(m.metadata || '{}');
                      ethnicity = meta.ethnicity || ethnicity;
                      gender = meta.gender || gender;
                    } catch {}

                    return (
                    <motion.div 
                      layoutId={`model-${m.id}`}
                      key={m.id}
                      className={`relative group rounded-[2rem] overflow-hidden border-2 transition-all duration-500 cursor-pointer ${selectedModel?.id === m.id ? 'border-neutral-950 shadow-xl ring-2 ring-neutral-900/10' : 'border-neutral-200/90 hover:border-neutral-400 bg-white shadow-xs'}`}
                      onClick={() => setSelectedModel(m)}
                    >
                      <div 
                        className="absolute top-4 left-4 z-20 p-2 bg-white/90 backdrop-blur-md rounded-xl border border-neutral-200 text-neutral-800 hover:bg-white transition-all shadow-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleModelSelection(m.id);
                        }}
                      >
                        {selectedModelIds.has(m.id) ? (
                          <CheckSquare size={20} className="text-neutral-950" />
                        ) : (
                          <Square size={20} className="text-neutral-400" />
                        )}
                      </div>

                      <img src={m.image_url} alt="Generated Model" className="w-full aspect-[3/4] object-cover" referrerPolicy="no-referrer" />
                      
                      <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity z-20 flex items-center gap-2">
                        <Button 
                          variant="secondary" 
                          className="p-2 bg-white/95 backdrop-blur-md border border-neutral-200 text-neutral-900 hover:bg-white flex items-center gap-1.5 px-3 select-none shadow-md"
                          onClick={(e: any) => {
                            e.stopPropagation();
                            openReviewModal(models.map(item => ({
                              id: item.id,
                              url: item.image_url,
                              type: 'image',
                              title: `${JSON.parse(item.metadata || '{}').ethnicity || ''} ${JSON.parse(item.metadata || '{}').gender || 'Model'}`,
                              subtitle: item.prompt || 'Generated Fashion Model'
                            })), idx);
                          }}
                        >
                          <Maximize2 size={15} />
                          <span className="text-[10px] font-bold">PREVIEW</span>
                        </Button>
                        <Button 
                          variant="secondary" 
                          className="p-2 bg-white/95 backdrop-blur-md border border-neutral-200 text-neutral-900 hover:bg-white flex items-center gap-2 px-3 select-none shadow-md"
                          disabled={isExporting}
                          onClick={(e: any) => {
                            e.stopPropagation();
                            handleExportPhotoshoot(m.image_url, `model_${m.id}.png`, stage1ExportRes);
                          }}
                        >
                          {isExporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                          <span className="text-[10px] font-bold">{isExporting ? '...' : stage1ExportRes.toUpperCase()}</span>
                        </Button>
                      </div>

                      <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/85 via-neutral-950/40 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-500 flex flex-col justify-end p-6">
                        <div className="space-y-3 translate-y-3 group-hover:translate-y-0 transition-transform duration-500">
                          <p className="text-white text-lg font-bold drop-shadow-sm">
                            {ethnicity} {gender}
                          </p>
                          <div className="flex gap-2">
                            <Button 
                              variant="secondary"
                              className="w-1/3 py-3 bg-white/20 hover:bg-white/30 text-white backdrop-blur-md border border-white/20 font-bold"
                              onClick={(e) => {
                                e.stopPropagation();
                                openReviewModal(models.map(item => ({
                                  id: item.id,
                                  url: item.image_url,
                                  type: 'image',
                                  title: `${JSON.parse(item.metadata || '{}').ethnicity || ''} ${JSON.parse(item.metadata || '{}').gender || 'Model'}`,
                                  subtitle: item.prompt || 'Generated Fashion Model'
                                })), idx);
                              }}
                            >
                              <Maximize2 size={16} className="mr-1" /> View
                            </Button>
                            <Button className="flex-1 py-3 bg-white hover:bg-neutral-100 text-neutral-950 font-bold shadow-md" onClick={() => selectModel(m)}>
                              Stage 2: Photoshoot <ArrowRight size={18} />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );})}
                </div>
              </div>
              </>
              )}
            </motion.div>
          )}

          {stage === 'stage2' && (
            <motion.div 
              key="stage2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10"
            >
              {!selectedModel ? (
                <div className="lg:col-span-12 flex flex-col items-center justify-center py-20 space-y-6 ai-card">
                  <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center border border-neutral-200 text-neutral-400">
                    <User size={32} />
                  </div>
                  <div className="text-center space-y-2">
                    <h3 className="text-2xl font-bold text-neutral-900">No Model Selected</h3>
                    <p className="text-neutral-500 text-sm">Please select or generate a model in Stage 1 first.</p>
                  </div>
                  <Button onClick={() => setStage('stage1')}>Go to Stage 1</Button>
                </div>
              ) : (
                <>
                  <div className="lg:col-span-4 space-y-8">
                <div className="space-y-2">
                  <h2 className="text-4xl font-display font-bold text-neutral-900">Virtual Photoshoot</h2>
                  <p className="text-sm text-neutral-500">Combine your model with garments.</p>
                </div>
                
                <div className="ai-card p-6 space-y-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="col-header">1. Model Image</p>
                      <button
                        onClick={() => setIsGalleryOpen(true)}
                        className="text-xs font-semibold text-neutral-800 hover:text-neutral-950 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 transition-colors shadow-2xs"
                      >
                        <FolderOpen size={14} /> Import from Library
                      </button>
                    </div>
                    {selectedModel ? (
                      <div className="relative group rounded-2xl overflow-hidden aspect-[3/4] max-h-56 w-full bg-neutral-900/5 border border-neutral-200/80 flex items-center justify-center p-1.5 shadow-2xs">
                        <img src={selectedModel.image_url} className="w-full h-full object-contain" alt="Model" referrerPolicy="no-referrer" />
                        <div className="absolute inset-0 bg-neutral-950/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <label className="cursor-pointer bg-white hover:bg-neutral-100 text-neutral-900 font-bold px-3 py-1.5 rounded-xl text-xs transition-colors shadow-md">
                            Change Model
                            <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('model')} />
                          </label>
                          <button
                            onClick={() => setIsGalleryOpen(true)}
                            className="bg-white hover:bg-neutral-100 text-neutral-900 font-bold px-3 py-1.5 rounded-xl text-xs transition-colors shadow-md flex items-center gap-1"
                          >
                            <FolderOpen size={13} /> Library
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors cursor-pointer">
                          <Upload size={22} className="text-neutral-400 mb-1.5" />
                          <span className="text-xs text-neutral-600 font-medium">Upload Model</span>
                          <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('model')} />
                        </label>
                        <button
                          onClick={() => setIsGalleryOpen(true)}
                          className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors"
                        >
                          <FolderOpen size={22} className="text-neutral-400 mb-1.5" />
                          <span className="text-xs text-neutral-600 font-medium">Import Library</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {!isDesignerMode ? (
                    <>
                      <div className="space-y-4">
                        <p className="col-header">2. Garments &amp; Accessories</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-neutral-700">Top Wear</label>
                            {stage2TopWear ? (
                              <div className="relative group rounded-2xl overflow-hidden aspect-square w-full bg-neutral-900/5 border border-neutral-200/80 flex items-center justify-center p-1.5 shadow-2xs">
                                <img src={stage2TopWear} className="w-full h-full object-contain" alt="Top" />
                                <button onClick={() => setStage2TopWear(null)} className="absolute top-2 right-2 p-1.5 bg-white/90 text-neutral-700 rounded-full hover:bg-red-500 hover:text-white transition-colors shadow-sm">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <label className="flex flex-col items-center justify-center w-full aspect-square border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors cursor-pointer">
                                <Upload size={18} className="text-neutral-400 mb-1" />
                                <span className="text-xs text-neutral-600 font-medium">Upload Top</span>
                                <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('top')} />
                              </label>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-neutral-700">Bottom Wear</label>
                            {stage2BottomWear ? (
                              <div className="relative group rounded-2xl overflow-hidden aspect-square w-full bg-neutral-900/5 border border-neutral-200/80 flex items-center justify-center p-1.5 shadow-2xs">
                                <img src={stage2BottomWear} className="w-full h-full object-contain" alt="Bottom" />
                                <button onClick={() => setStage2BottomWear(null)} className="absolute top-2 right-2 p-1.5 bg-white/90 text-neutral-700 rounded-full hover:bg-red-500 hover:text-white transition-colors shadow-sm">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <label className="flex flex-col items-center justify-center w-full aspect-square border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors cursor-pointer">
                                <Upload size={18} className="text-neutral-400 mb-1" />
                                <span className="text-xs text-neutral-600 font-medium">Upload Bottom</span>
                                <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('bottom')} />
                              </label>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-neutral-700">Jacket / Outerwear</label>
                            {stage2Jacket ? (
                              <div className="relative group rounded-2xl overflow-hidden aspect-square w-full bg-neutral-900/5 border border-neutral-200/80 flex items-center justify-center p-1.5 shadow-2xs">
                                <img src={stage2Jacket} className="w-full h-full object-contain" alt="Jacket" />
                                <button onClick={() => setStage2Jacket(null)} className="absolute top-2 right-2 p-1.5 bg-white/90 text-neutral-700 rounded-full hover:bg-red-500 hover:text-white transition-colors shadow-sm">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <label className="flex flex-col items-center justify-center w-full aspect-square border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors cursor-pointer">
                                <Upload size={18} className="text-neutral-400 mb-1" />
                                <span className="text-xs text-neutral-600 font-medium">Upload Jacket</span>
                                <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('jacket')} />
                              </label>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-neutral-700">Shoes / Footwear</label>
                            {stage2Shoes ? (
                              <div className="relative group rounded-2xl overflow-hidden aspect-square w-full bg-neutral-900/5 border border-neutral-200/80 flex items-center justify-center p-1.5 shadow-2xs">
                                <img src={stage2Shoes} className="w-full h-full object-contain" alt="Shoes" />
                                <button onClick={() => setStage2Shoes(null)} className="absolute top-2 right-2 p-1.5 bg-white/90 text-neutral-700 rounded-full hover:bg-red-500 hover:text-white transition-colors shadow-sm">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <label className="flex flex-col items-center justify-center w-full aspect-square border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors cursor-pointer">
                                <Upload size={18} className="text-neutral-400 mb-1" />
                                <span className="text-xs text-neutral-600 font-medium">Upload Shoes</span>
                                <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('shoes')} />
                              </label>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-neutral-700">Cap / Headwear</label>
                            {stage2Accessories ? (
                              <div className="relative group rounded-2xl overflow-hidden aspect-square w-full bg-neutral-900/5 border border-neutral-200/80 flex items-center justify-center p-1.5 shadow-2xs">
                                <img src={stage2Accessories} className="w-full h-full object-contain" alt="Cap & Accessories" />
                                <button onClick={() => setStage2Accessories(null)} className="absolute top-2 right-2 p-1.5 bg-white/90 text-neutral-700 rounded-full hover:bg-red-500 hover:text-white transition-colors shadow-sm">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <label className="flex flex-col items-center justify-center w-full aspect-square border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors cursor-pointer">
                                <Upload size={18} className="text-neutral-400 mb-1" />
                                <span className="text-xs text-neutral-600 font-medium text-center px-1">Upload Cap</span>
                                <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('accessories')} />
                              </label>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-neutral-700">Bag (Handbag / Tote)</label>
                            {stage2Bag ? (
                              <div className="relative group rounded-2xl overflow-hidden aspect-square w-full bg-neutral-900/5 border border-neutral-200/80 flex items-center justify-center p-1.5 shadow-2xs">
                                <img src={stage2Bag} className="w-full h-full object-contain" alt="Bag" />
                                <button onClick={() => setStage2Bag(null)} className="absolute top-2 right-2 p-1.5 bg-white/90 text-neutral-700 rounded-full hover:bg-red-500 hover:text-white transition-colors shadow-sm">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <label className="flex flex-col items-center justify-center w-full aspect-square border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors cursor-pointer">
                                <Upload size={18} className="text-neutral-400 mb-1" />
                                <span className="text-xs text-neutral-600 font-medium text-center px-1">Upload Bag</span>
                                <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('bag')} />
                              </label>
                            )}
                          </div>
                        </div>
                        
                        <div className="relative py-1">
                          <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-neutral-200"></div>
                          </div>
                          <div className="relative flex justify-center">
                            <span className="bg-white px-2 text-[10px] text-neutral-400 font-bold uppercase tracking-wider">OR ONE-PIECE</span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-neutral-700">Full Dress</label>
                          {stage2Dress ? (
                            <div className="relative group rounded-2xl overflow-hidden h-28 w-full bg-neutral-900/5 border border-neutral-200/80 flex items-center justify-center p-1.5 shadow-2xs">
                              <img src={stage2Dress} className="w-full h-full object-contain" alt="Dress" />
                              <button onClick={() => setStage2Dress(null)} className="absolute top-2 right-2 p-1.5 bg-white/90 text-neutral-700 rounded-full hover:bg-red-500 hover:text-white transition-colors shadow-sm">
                                <X size={14} />
                              </button>
                            </div>
                          ) : (
                            <label className="flex flex-col items-center justify-center w-full h-20 border-2 border-dashed border-neutral-300 rounded-2xl bg-neutral-50/70 hover:bg-neutral-100/70 hover:border-neutral-400 transition-colors cursor-pointer">
                              <Upload size={18} className="text-neutral-400 mb-1" />
                              <span className="text-xs text-neutral-600 font-medium">Upload Full Dress</span>
                              <input type="file" className="hidden" accept="image/*" onChange={handleStage2Upload('dress')} />
                            </label>
                          )}
                        </div>
                      </div>

                      <div className="space-y-4">
                        <p className="col-header">3. Photoshoot Prompt</p>
                        <textarea 
                          value={stage2Prompt}
                          onChange={(e) => setStage2Prompt(e.target.value)}
                          placeholder="Describe lighting, environment, and fashion mood..."
                          className="w-full h-24 bg-neutral-50 border border-neutral-300 rounded-xl p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 transition-colors resize-none shadow-xs"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="col-header">4. Negative Prompt</p>
                          <span className="text-[10px] text-neutral-400 font-mono">Avoid artifacts</span>
                        </div>
                        <textarea 
                          value={stage2NegativePrompt}
                          onChange={(e) => setStage2NegativePrompt(e.target.value)}
                          placeholder="deformed, distorted, ugly, blurry, bad anatomy, bad hands, low quality..."
                          className="w-full h-16 bg-neutral-50 border border-neutral-300 rounded-xl p-2.5 text-xs text-neutral-800 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 transition-colors resize-none shadow-xs"
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between p-3.5 bg-neutral-50 border border-neutral-200 rounded-2xl shadow-2xs">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <p className="col-header">5. Custom Size</p>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${stage2CustomSize ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-600'}`}>
                                {stage2CustomSize ? 'ON' : 'OFF'}
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-500">
                              {stage2CustomSize 
                                ? "Renders output with custom dimensions via EmptyLatentImage" 
                                : "Canvas size follows Model Image (<image1>) directly"}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setStage2CustomSize(!stage2CustomSize)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              stage2CustomSize ? 'bg-neutral-900' : 'bg-neutral-300'
                            }`}
                            role="switch"
                            aria-checked={stage2CustomSize}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                stage2CustomSize ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        {stage2CustomSize && (
                          <div className="space-y-2.5 p-3.5 bg-neutral-50 border border-neutral-200 rounded-2xl animate-in fade-in duration-200 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-neutral-700">Dimensions Preset</label>
                              <span className="text-[10px] font-mono text-neutral-500 font-bold">
                                {stage2ResolutionPreset === 'custom' ? `${stage2CustomWidth} x ${stage2CustomHeight}` : stage2ResolutionPreset}
                              </span>
                            </div>
                            <div className="relative">
                              <select 
                                value={stage2ResolutionPreset}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setStage2ResolutionPreset(val);
                                  if (val === '896x1152') { setStage2CustomWidth(896); setStage2CustomHeight(1152); }
                                  else if (val === '768x1024') { setStage2CustomWidth(768); setStage2CustomHeight(1024); }
                                  else if (val === '1024x1024') { setStage2CustomWidth(1024); setStage2CustomHeight(1024); }
                                  else if (val === '896x1344') { setStage2CustomWidth(896); setStage2CustomHeight(1344); }
                                  else if (val === '1024x1536') { setStage2CustomWidth(1024); setStage2CustomHeight(1536); }
                                  else if (val === '1280x720') { setStage2CustomWidth(1280); setStage2CustomHeight(720); }
                                  else if (val === '768x1344') { setStage2CustomWidth(768); setStage2CustomHeight(1344); }
                                  else if (val === '2400x3200') { setStage2CustomWidth(2400); setStage2CustomHeight(3200); }
                                }}
                                className="w-full bg-white hover:bg-neutral-50 border border-neutral-300 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 text-neutral-900 font-medium transition-all appearance-none cursor-pointer pr-10 shadow-xs text-xs"
                              >
                                <option value="896x1152">896 x 1152 (Portrait 3:4 - High Fashion Editorial)</option>
                                <option value="768x1024">768 x 1024 (Classic Portrait 3:4 - Studio Catalog)</option>
                                <option value="1024x1024">1024 x 1024 (Square 1:1 - Instagram & Social Feed)</option>
                                <option value="896x1344">896 x 1344 (Full Length 2:3 - Runway Lookbook)</option>
                                <option value="1024x1536">1024 x 1536 (Full Length 2:3 - High Resolution)</option>
                                <option value="1280x720">1280 x 720 (Landscape 16:9 - Campaign Banner)</option>
                                <option value="768x1344">768 x 1344 (Mobile 9:16 - Stories & Reels)</option>
                                <option value="2400x3200">2400 x 3200 (Ultra HD 3:4 - Auto-Enhanced)</option>
                                <option value="custom">Custom Dimensions (Width x Height)</option>
                              </select>
                              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500">
                                <ChevronDown size={14} />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 pt-1">
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold uppercase text-neutral-500">Width (px)</label>
                                <input
                                  type="number"
                                  min={256}
                                  max={3840}
                                  step={32}
                                  value={stage2CustomWidth}
                                  onChange={(e) => {
                                    setStage2CustomWidth(parseInt(e.target.value) || 2400);
                                    setStage2ResolutionPreset('custom');
                                  }}
                                  className="w-full bg-white border border-neutral-300 rounded-xl px-3 py-1.5 text-xs text-neutral-900 font-mono focus:outline-none focus:ring-2 focus:ring-neutral-900/20 shadow-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold uppercase text-neutral-500">Height (px)</label>
                                <input
                                  type="number"
                                  min={256}
                                  max={3840}
                                  step={32}
                                  value={stage2CustomHeight}
                                  onChange={(e) => {
                                    setStage2CustomHeight(parseInt(e.target.value) || 3200);
                                    setStage2ResolutionPreset('custom');
                                  }}
                                  className="w-full bg-white border border-neutral-300 rounded-xl px-3 py-1.5 text-xs text-neutral-900 font-mono focus:outline-none focus:ring-2 focus:ring-neutral-900/20 shadow-xs"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <DesignerPanel 
                      layers={layers}
                      setLayers={setLayers}
                      selectedLayerId={selectedLayerId}
                      setSelectedLayerId={setSelectedLayerId}
                    />
                  )}

                  <div className="pt-4 space-y-3">
                    <Button 
                      onClick={handleGeneratePhotoshoot} 
                      disabled={loading || !selectedModel || (isDesignerMode && layers.length === 0)}
                      className="w-full h-14 text-lg"
                    >
                      {loading ? <Loader2 className="animate-spin" /> : <Camera size={20} />}
                      Generate Photoshoot
                    </Button>
                    <div className="flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                      <Lock size={12} className="text-neutral-800" />
                      Identity, Pose &amp; Background Locked
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8 space-y-8">
                <div className="flex items-center justify-between">
                  <h3 className="col-header">Photoshoot Results</h3>
                  <div className="flex gap-3">
                    {isDesignerMode && (
                      <Button
                        variant="secondary"
                        className="py-2 px-4 text-xs border-neutral-300 text-neutral-800 hover:bg-neutral-100"
                        onClick={handleAutoColorways}
                        disabled={loading || layers.length === 0}
                      >
                        <Zap size={14} className="mr-2" /> Auto Colorways
                      </Button>
                    )}
                    {stage2Results.length > 0 && (
                      <>
                        <Button 
                          variant="secondary" 
                          className={`py-2 px-4 text-sm border-red-200 transition-all ${confirmClear === 'photoshoots' ? 'bg-red-500 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}
                          onClick={handleClearPhotoshoots}
                        >
                          <Trash2 size={14} className="mr-1.5" /> {confirmClear === 'photoshoots' ? 'Confirm Clear?' : 'Clear Photoshoots'}
                        </Button>
                        <Button 
                          variant="secondary" 
                          className="py-2 px-6 text-sm"
                          onClick={() => setStage('stage3')}
                        >
                          Next: Pose Generation <ArrowRight size={16} className="ml-2" />
                        </Button>
                      </>
                    )}
                    <Button variant="secondary" className="py-2 px-6 text-sm" onClick={() => setStage('landing')}>Back</Button>
                  </div>
                </div>

                {isDesignerMode && (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">Design Variants</p>
                      <button
                        onClick={handleSaveVariant}
                        disabled={stage2Results.length === 0}
                        className="text-xs text-neutral-900 font-bold hover:underline disabled:opacity-30"
                      >
                        + Save Current as Variant
                      </button>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                      {variants.map((variant) => (
                        <div
                          key={variant.id}
                          onClick={() => handleSwitchVariant(variant.id)}
                          className={`flex-shrink-0 w-32 group cursor-pointer transition-all ${
                            activeVariantId === variant.id ? 'scale-105' : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          <div className={`aspect-[3/4] rounded-xl overflow-hidden border-2 mb-2 ${
                            activeVariantId === variant.id ? 'border-neutral-950 shadow-md' : 'border-neutral-200 bg-white'
                          }`}>
                            {variant.outputImage ? (
                              <img src={variant.outputImage} className="w-full h-full object-cover" alt={variant.name} />
                            ) : (
                              <div className="w-full h-full bg-neutral-100 flex items-center justify-center">
                                <ImageIcon size={24} className="text-neutral-400" />
                              </div>
                            )}
                          </div>
                          <p className="text-[10px] font-bold text-center truncate text-neutral-800">{variant.name}</p>
                        </div>
                      ))}
                      {variants.length === 0 && (
                        <div className="w-full py-8 border border-dashed border-neutral-300 rounded-2xl flex items-center justify-center bg-white">
                          <p className="text-xs text-neutral-400 italic">No variants saved yet</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {error && (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-sm">
                    {error}
                  </div>
                )}

                {stage2Results.length === 0 && !loading && !error && (
                  <div className="h-[600px] flex flex-col items-center justify-center border-2 border-dashed border-neutral-300 rounded-[2rem] bg-neutral-50/50 p-8 text-center">
                    <Camera size={48} className="text-neutral-300 mb-4" />
                    <p className="text-neutral-800 font-bold text-lg">No photoshoots generated yet</p>
                    <p className="text-neutral-500 text-sm mt-1">Upload garments and generate in Studio Engine to see results</p>
                  </div>
                )}

                {loading && stage2Results.length === 0 && (
                  <div className="h-[600px] flex flex-col items-center justify-center border border-neutral-200 rounded-[2rem] bg-white p-8 text-center shadow-xs">
                    <Loader2 size={48} className="text-neutral-900 animate-spin mb-4" />
                    <p className="text-neutral-900 font-bold text-lg animate-pulse">Generating photoshoot in Studio Engine...</p>
                    <p className="text-neutral-500 text-sm mt-1">Applying cloth drape, neural segmentation &amp; studio lighting</p>
                  </div>
                )}

                {stage2Results.length > 0 && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between bg-neutral-100/90 p-4 rounded-2xl border border-neutral-200 gap-4 shadow-xs">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-neutral-700">Export Quality:</span>
                        <div className="flex bg-neutral-200/80 rounded-lg p-0.5">
                          <button 
                            onClick={() => setStage2ExportRes('default')}
                            className={`px-3 py-1 text-xs rounded-md transition-colors font-bold ${stage2ExportRes === 'default' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                          >
                            Default
                          </button>
                          <button 
                            onClick={() => setStage2ExportRes('hq')}
                            className={`px-3 py-1 text-xs rounded-md transition-colors font-bold ${stage2ExportRes === 'hq' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                          >
                            High Quality
                          </button>
                          <button 
                            onClick={() => setStage2ExportRes('4k')}
                            className={`px-3 py-1 text-xs rounded-md transition-colors font-bold ${stage2ExportRes === '4k' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                          >
                            4K Upscale
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-neutral-700">Preview Mode:</span>
                        <div className="flex bg-neutral-200/80 rounded-lg p-0.5">
                          <button 
                            onClick={() => setShowMaskPreview(false)}
                            className={`px-3 py-1 text-xs rounded-md transition-colors font-bold ${!showMaskPreview ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                          >
                            Result
                          </button>
                          <button 
                            onClick={() => setShowMaskPreview(true)}
                            className={`px-3 py-1 text-xs rounded-md transition-colors font-bold ${showMaskPreview ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                          >
                            Masks
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-neutral-700">Compression:</span>
                        <div className="flex bg-neutral-200/80 rounded-lg p-0.5">
                          <button 
                            onClick={() => setIsCompressionEnabled(true)}
                            className={`px-3 py-1 text-xs rounded-md transition-colors font-bold ${isCompressionEnabled ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                          >
                            On
                          </button>
                          <button 
                            onClick={() => setIsCompressionEnabled(false)}
                            className={`px-3 py-1 text-xs rounded-md transition-colors font-bold ${!isCompressionEnabled ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                          >
                            Off (HQ)
                          </button>
                        </div>
                      </div>
                    </div>

                    {isDesignerMode && (
                      <div className="space-y-6">
                        <div className="flex items-center justify-between">
                          <h3 className="col-header">Design Variants</h3>
                          <Button 
                            variant="secondary" 
                            onClick={handleSaveVariant}
                            className="py-1.5 px-4 text-[10px] rounded-full"
                          >
                            <Plus size={14} /> Save Current as Variant
                          </Button>
                        </div>
                        <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
                          {variants.map(v => (
                            <motion.div 
                              key={v.id}
                              whileHover={{ y: -2 }}
                              onClick={() => handleSwitchVariant(v.id)}
                              className={`min-w-[120px] ai-card p-3 cursor-pointer transition-all border ${activeVariantId === v.id ? 'ring-2 ring-neutral-900 border-neutral-900' : 'border-neutral-200 hover:border-neutral-400'}`}
                            >
                              <div className="aspect-[3/4] bg-neutral-100 rounded-xl mb-2 overflow-hidden border border-neutral-200">
                                {v.outputImage ? (
                                  <img src={v.outputImage} className="w-full h-full object-cover" alt={v.name} />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-neutral-400">
                                    <ImageIcon size={24} />
                                  </div>
                                )}
                              </div>
                              <p className="text-[10px] font-bold text-center truncate text-neutral-900">{v.name}</p>
                            </motion.div>
                          ))}
                          {variants.length === 0 && (
                            <div className="w-full py-8 text-center text-xs text-neutral-400 border border-dashed border-neutral-300 rounded-2xl bg-neutral-50/50">
                              No variants saved yet.
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {stage2Results.map((url, i) => (
                        <motion.div 
                          key={i}
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="relative group rounded-2xl overflow-hidden ai-card cursor-pointer border border-neutral-200 hover:border-neutral-400 transition-all duration-300"
                          onClick={() => openReviewModal(stage2Results.map((u, idx) => ({
                            url: u,
                            type: 'image',
                            title: `Photoshoot Shot #${idx + 1}`,
                            subtitle: stage2Prompt || 'Virtual Try-On Result'
                          })), i)}
                        >
                          <div className="w-full aspect-[3/4] bg-neutral-900/5 flex items-center justify-center p-1.5">
                            <img src={url} alt={`Result ${i}`} className="w-full h-full object-contain" />
                          </div>
                          <div className="absolute inset-0 bg-neutral-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3 p-4">
                            <Button 
                              variant="secondary" 
                              className="bg-white text-neutral-900 hover:bg-neutral-100 font-bold shadow-md text-xs py-2 px-4"
                              onClick={(e) => {
                                e.stopPropagation();
                                openReviewModal(stage2Results.map((u, idx) => ({
                                  url: u,
                                  type: 'image',
                                  title: `Photoshoot Shot #${idx + 1}`,
                                  subtitle: stage2Prompt || 'Virtual Try-On Result'
                                })), i);
                              }}
                            >
                              <Maximize2 size={14} className="mr-1.5" /> Review
                            </Button>
                            <Button 
                              variant="secondary" 
                              className="bg-white/20 hover:bg-white/30 text-white border-white/20 text-xs py-2 px-4 font-bold"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleExportPhotoshoot(url, `photoshoot_${i}.png`, stage2ExportRes);
                              }}
                            >
                              <Download size={14} className="mr-1.5" />
                              {stage2ExportRes.toUpperCase()}
                            </Button>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              </>
              )}
            </motion.div>
          )}

          {stage === 'stage3' && (
            <motion.div 
              key="stage3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10"
            >
              {!selectedModel ? (
                <div className="lg:col-span-12 flex flex-col items-center justify-center py-20 space-y-6 ai-card bg-neutral-50 border border-neutral-200">
                  <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center border border-neutral-200 shadow-xs">
                    <User size={32} className="text-neutral-400" />
                  </div>
                  <div className="text-center space-y-2">
                    <h3 className="text-2xl font-bold text-neutral-900">No Model Selected</h3>
                    <p className="text-neutral-500">Please select or generate a model in Stage 1, or import one from your library.</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button onClick={() => setStage('stage1')}>Go to Stage 1</Button>
                    <Button variant="secondary" onClick={() => setIsGalleryOpen(true)}>
                      <FolderOpen size={16} /> Import from Library
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="lg:col-span-4 space-y-8">
                <div className="space-y-2">
                  <h2 className="text-4xl font-display font-bold text-neutral-900 tracking-tight">Pose Generator</h2>
                  <p className="text-sm text-neutral-500">Generate multiple poses for your selected model.</p>
                </div>

                <div className="ai-card p-3 border border-neutral-200">
                  <div className="w-full aspect-[3/4] bg-neutral-900/5 rounded-[1.5rem] flex items-center justify-center p-1.5 overflow-hidden">
                    <img src={stage2Results.length > 0 ? stage2Results[0] : selectedModel.image_url} alt="Source Model" className="w-full h-full object-contain rounded-[1.2rem]" referrerPolicy="no-referrer" />
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="col-header">Source Identity</p>
                      <button
                        onClick={() => setIsGalleryOpen(true)}
                        className="text-xs font-semibold text-neutral-800 hover:text-neutral-950 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 transition-colors shadow-2xs"
                      >
                        <FolderOpen size={14} /> Import from Library
                      </button>
                    </div>
                    <p className="text-sm font-bold text-neutral-900">Project: {currentProject?.name}</p>
                  </div>
                </div>

                <div className="space-y-6 ai-card p-8">
                  <Input 
                    label="Gender" 
                    value={poseGender} 
                    onChange={setPoseGender} 
                    options={['Female', 'Male', 'Non-binary']}
                  />
                  <Input 
                    label="Pose Pack" 
                    value={posePack} 
                    onChange={setPosePack} 
                    options={['Fashion Pose Pack', 'Catalog Pose Pack', 'Walking Pose Pack', 'Dynamic Pose Pack', 'Editorial Pose Pack', 'Streetwear Pose Pack', 'Lingerie/Swimwear Pose Pack']}
                  />
                  <Input 
                    label="Category" 
                    value={poseCategory} 
                    onChange={setPoseCategory} 
                    options={['Full Body', 'Top Wear', 'Bottom Wear', 'Dress', 'Outerwear', 'Bra', 'Panty', 'Swimsuit', 'Accessories', 'Headshot']}
                  />
                  <Input 
                    label="Number of Poses" 
                    value={poseCount} 
                    onChange={setPoseCount} 
                    options={['3', '5', '10']}
                  />
                  <Input 
                    label="Background" 
                    value={poseBackground} 
                    onChange={setPoseBackground} 
                    options={[
                      'Keep the Same Background', 
                      'Studio white background', 
                      'Studio grey background',
                      'Studio black background',
                      'Urban street, daytime', 
                      'Urban street, night neon',
                      'Nature/Forest, sunlight', 
                      'Beach, sunset',
                      'Minimalist concrete loft', 
                      'Luxury interior, modern', 
                      'Parisian cafe',
                      'Desert dunes',
                      'Mountain peak',
                      'Cyberpunk city',
                      'Art gallery'
                    ]}
                  />

                  <div className="space-y-2">
                    <label className="col-header font-semibold text-neutral-700 tracking-wider text-[11px] uppercase">
                      Additional Pose Prompts &amp; Details
                    </label>
                    <textarea 
                      value={poseCustomPrompt}
                      onChange={(e) => setPoseCustomPrompt(e.target.value)}
                      placeholder="Add specific details: dramatic studio lighting, windswept hair, intense gaze, specific prop, camera angle..."
                      className="w-full h-20 bg-neutral-50 hover:bg-neutral-100 border border-neutral-300 rounded-xl p-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 transition-all resize-none shadow-xs"
                    />
                  </div>
                  
                  <div className="pt-4 space-y-3">
                    <Button 
                      onClick={handleGeneratePoses} 
                      disabled={loading}
                      className="w-full h-14 text-lg"
                    >
                      {loading ? <Loader2 className="animate-spin" /> : <Grid size={20} />}
                      Generate Pose Pack
                    </Button>
                    <div className="flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-neutral-500 font-mono">
                      <div className={`w-1.5 h-1.5 rounded-full ${genMode === 'local' ? 'bg-emerald-500' : 'bg-neutral-900'}`} />
                      Using {genMode === 'local' ? 'Local PC Mode' : 'Cloud Mode'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8 space-y-8">
                <div className="flex items-center justify-between">
                  <h3 className="col-header">Pose Pack Results</h3>
                  <div className="flex gap-3">
                    {poses.length > 0 && (
                      <Button 
                        variant="secondary" 
                        className={`py-2 px-6 text-sm border-red-500/20 transition-all ${confirmClear === 'poses' ? 'bg-red-500 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}
                        onClick={handleClearPoses}
                      >
                        <Trash2 size={14} /> {confirmClear === 'poses' ? 'Confirm Clear?' : 'Clear Poses'}
                      </Button>
                    )}
                    <Button variant="secondary" className="py-2 px-6 text-sm" onClick={() => setStage('stage1')}>Back to Models</Button>
                    <Button 
                      variant="primary" 
                      className="py-2 px-6 text-sm"
                      onClick={handleDownloadZip}
                      disabled={loading || poses.length === 0}
                    >
                      {loading ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />} 
                      Download ZIP ({stage3ExportRes.toUpperCase()})
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between bg-neutral-100/90 p-4 rounded-2xl border border-neutral-200 gap-4 shadow-xs">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] text-neutral-600 uppercase tracking-widest font-bold">Export Quality:</span>
                    <div className="flex bg-neutral-200/80 rounded-lg p-0.5">
                      <button 
                        onClick={() => setStage3ExportRes('default')}
                        className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${stage3ExportRes === 'default' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                      >
                        NORMAL
                      </button>
                      <button 
                        onClick={() => setStage3ExportRes('hq')}
                        className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${stage3ExportRes === 'hq' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                      >
                        HD
                      </button>
                      <button 
                        onClick={() => setStage3ExportRes('4k')}
                        className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${stage3ExportRes === '4k' ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                      >
                        4K
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[10px] text-neutral-600 uppercase tracking-widest font-bold">Compressed:</span>
                    <div className="flex bg-neutral-200/80 rounded-lg p-0.5">
                      <button 
                        onClick={() => setIsCompressionEnabled(true)}
                        className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${isCompressionEnabled ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                      >
                        ON
                      </button>
                      <button 
                        onClick={() => setIsCompressionEnabled(false)}
                        className={`px-3 py-1 text-[10px] rounded-md transition-colors font-bold select-none ${!isCompressionEnabled ? 'bg-neutral-900 text-white shadow-xs' : 'text-neutral-600 hover:text-neutral-900'}`}
                      >
                        OFF
                      </button>
                    </div>
                  </div>
                </div>

                {error && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-6 bg-red-50 border border-red-200 text-red-600 rounded-3xl text-sm flex flex-col gap-4"
                  >
                    <div className="flex gap-3 items-center">
                      <div className="w-8 h-8 bg-red-100 text-red-600 font-bold rounded-full flex items-center justify-center">!</div>
                      <p className="font-medium">{error}</p>
                    </div>
                    <div className="flex gap-3">
                      <Button 
                        variant="secondary" 
                        className="py-2 px-4 text-xs bg-white border border-red-200 text-red-600 hover:bg-red-50" 
                        onClick={handleGeneratePoses}
                      >
                        <RefreshCw size={14} /> Retry
                      </Button>
                    </div>
                  </motion.div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                  {loading && (
                    <div className="aspect-[3/4] ai-card flex flex-col items-center justify-center gap-6 animate-pulse bg-neutral-50 border border-neutral-200">
                      <div className="ai-scan-line" />
                      <Loader2 className="animate-spin text-neutral-900" size={32} />
                      <p className="col-header text-neutral-700">Synthesizing Poses...</p>
                    </div>
                  )}
                  
                  {poses.map((p, idx) => (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      key={p.id} 
                      className="relative group rounded-3xl overflow-hidden border border-neutral-200 bg-white shadow-xs hover:border-neutral-400 hover:shadow-md transition-all duration-300 cursor-pointer"
                      onClick={() => openReviewModal(poses.map(item => ({
                        id: item.id,
                        url: item.image_url,
                        type: 'image',
                        title: item.pose_type,
                        subtitle: 'Studio Pose Variation'
                      })), idx)}
                    >
                      <div className="w-full aspect-[3/4] bg-neutral-900/5 flex items-center justify-center p-1.5">
                        <img src={p.image_url} alt={p.pose_type} className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                      </div>
                      <div className="absolute top-4 left-4 bg-neutral-900/85 backdrop-blur-md text-white text-[10px] px-3 py-1.5 rounded-lg uppercase font-bold tracking-[0.15em] border border-neutral-700/80 shadow-xs">
                        {p.pose_type}
                      </div>
                      <div className="absolute inset-0 bg-neutral-950/60 opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-center justify-center gap-3 p-4">
                        <Button 
                          variant="secondary" 
                          className="bg-white text-neutral-900 hover:bg-neutral-100 font-bold border-none py-2 px-4 shadow-xl flex items-center gap-1.5 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            openReviewModal(poses.map(item => ({
                              id: item.id,
                              url: item.image_url,
                              type: 'image',
                              title: item.pose_type,
                              subtitle: 'Studio Pose Variation'
                            })), idx);
                          }}
                        >
                          <Maximize2 size={14} /> Review
                        </Button>
                        <Button 
                          variant="secondary" 
                          className="bg-white/20 text-white hover:bg-white/30 backdrop-blur-md border border-white/20 py-2 px-4 shadow-xl flex items-center gap-1.5 text-xs font-bold"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleExportPhotoshoot(p.image_url, `pose_${p.pose_type.replace(/\s+/g, '_')}.png`, stage3ExportRes);
                          }}
                        >
                          <Download size={14} />
                          <span className="uppercase">{isExporting ? '...' : stage3ExportRes}</span>
                        </Button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
              </>
              )}
            </motion.div>
          )}

          {stage === 'stage5' && (
            <motion.div 
              key="stage5"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <Stage5RunwayVideo 
                initialImage={stage2Results[0] || selectedModel?.image_url || null}
                engineMode={genMode}
                onOpenGpuModal={() => setIsGpuModalOpen(true)}
              />
            </motion.div>
          )}

          {stage === 'how-to-use' && (
            <motion.div 
              key="how-to-use"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <HowToUse />
            </motion.div>
          )}

          {stage === 'privacy' && (
            <motion.div 
              key="privacy"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <PrivacyPolicy />
            </motion.div>
          )}

          {stage === 'api-access' && (
            <motion.div 
              key="api-access"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <APIAccess />
            </motion.div>
          )}

          {stage === 'admin' && userProfile?.role === 'admin' && (
            <motion.div 
              key="admin"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <AdminDashboard currentUserEmail={user?.email || null} />
            </motion.div>
          )}
        </>
      )}
    </AnimatePresence>
  </main>

      {/* New Project Modal */}
      <AnimatePresence>
        {showNewProjectModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-brand-bg/80 backdrop-blur-md"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="ai-card w-full max-w-md p-10 shadow-2xl relative overflow-hidden"
            >
              <div className="absolute -top-24 -right-24 w-48 h-48 bg-brand-accent/10 rounded-full blur-[60px]" />
              <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-brand-secondary/10 rounded-full blur-[60px]" />
              
              <h3 className="text-3xl font-display font-bold mb-8 relative z-10">Create New Project</h3>
              <div className="space-y-8 relative z-10">
                <Input 
                  label="Project Name" 
                  value={newProjectName} 
                  onChange={setNewProjectName} 
                  placeholder="e.g. Summer Collection 2026"
                />
                <div className="flex gap-4 pt-4">
                  <Button variant="secondary" className="flex-1" onClick={() => setShowNewProjectModal(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" className="flex-1" onClick={createProject}>
                    Create
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}

        <AuthModal 
          isOpen={showAuthModal} 
          onClose={() => setShowAuthModal(false)} 
        />
      </AnimatePresence>

      {/* Footer (White & Grey Minimalist) */}
      <footer className="border-t border-neutral-200 bg-white/90 backdrop-blur-md p-10 mt-auto relative z-10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-3 cursor-pointer group" onClick={() => setStage('landing')}>
            <Logo className="w-8 h-8" />
            <span className="text-xs font-mono font-bold text-neutral-800 uppercase tracking-[0.2em]">VP-Ai Virtual Studio</span>
          </div>
          <div className="flex gap-8">
            <button onClick={() => setStage('how-to-use')} className="text-xs font-mono font-medium text-neutral-600 hover:text-neutral-900 transition-colors">How to Use</button>
            <button onClick={() => setStage('privacy')} className="text-xs font-mono font-medium text-neutral-600 hover:text-neutral-900 transition-colors">Privacy Policy</button>
            <button onClick={() => setStage('api-access')} className="text-xs font-mono font-medium text-neutral-600 hover:text-neutral-900 transition-colors">API Access</button>
          </div>
        </div>
      </footer>
    </div>
  );
};
