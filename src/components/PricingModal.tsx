import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, X, Zap, Crown, Star, ShieldCheck, CreditCard, Loader2, ArrowLeft, AlertCircle } from 'lucide-react';
import { BRANDING } from '../config/branding';
import { getAuthToken } from '../services/authService';

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRequireAuth?: () => void;
  currentPlan: string;
}

const Button = ({ children, onClick, variant = 'primary', className = '', disabled = false, loading = false }: any) => {
  const variants = {
    primary: 'ai-button-primary',
    secondary: 'ai-button-secondary',
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`px-6 py-3 rounded-xl font-bold transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-50 ${variants[variant as keyof typeof variants]} ${className}`}
    >
      {loading ? <Loader2 className="animate-spin" size={18} /> : children}
    </button>
  );
};

export const PricingModal = ({ isOpen, onClose, onRequireAuth, currentPlan }: PricingModalProps) => {
  const [selectedPlan, setSelectedPlan] = useState<'pro' | 'enterprise'>('pro');
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);

  const plans = [
    {
      id: 'free' as const,
      name: 'Free',
      price: '$0',
      description: 'Perfect for getting started',
      features: [
        '15 Model generations / month',
        'Standard resolution',
        'Basic pose library',
        'Community support',
      ],
      buttonText: currentPlan === 'free' ? 'Current Plan' : 'Manage Subscription',
      buttonVariant: 'secondary',
      highlight: false,
      disabled: currentPlan === 'free',
    },
    {
      id: 'pro' as const,
      name: 'Pro',
      price: '$29',
      period: '/month',
      description: 'For professional creators',
      features: [
        '1,000 high-resolution generations / month',
        '4K Ultra-HD export pipeline',
        'Custom pose & multi-garment styling',
        'Priority processing queue',
        'Commercial usage rights',
        'Server-verified billing protection',
      ],
      buttonText: currentPlan === 'pro' ? 'Current Plan' : 'Upgrade to Pro',
      buttonVariant: 'primary',
      highlight: true,
      disabled: currentPlan === 'pro',
    },
    {
      id: 'enterprise' as const,
      name: 'Enterprise',
      price: '$99',
      period: '/month',
      description: 'For fashion houses & teams',
      features: [
        '10,000 generations / month',
        'Dedicated brand workspace & RBAC',
        'White-label commercial licensing',
        'Priority enterprise support',
      ],
      buttonText: currentPlan === 'enterprise' ? 'Current Plan' : 'Upgrade to Enterprise',
      buttonVariant: 'secondary',
      highlight: false,
      disabled: currentPlan === 'enterprise',
    },
  ];

  const handleStartStripeCheckout = async (planId: 'pro' | 'enterprise') => {
    setBillingError(null);
    setSelectedPlan(planId);
    const token = await getAuthToken();
    if (!token) {
      onClose();
      onRequireAuth?.();
      return;
    }

    setIsUpgrading(true);
    try {
      const res = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planId }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not initiate secure checkout session.');
      }

      if (data.url && typeof data.url === 'string' && data.url.startsWith('https://')) {
        window.location.href = data.url;
      } else {
        throw new Error('Invalid checkout session URL received from server.');
      }
    } catch (err: any) {
      setBillingError(err.message || 'Billing checkout failed.');
    } finally {
      setIsUpgrading(false);
    }
  };

  const handleManageBilling = async () => {
    setBillingError(null);
    const token = await getAuthToken();
    if (!token) {
      onClose();
      onRequireAuth?.();
      return;
    }

    setIsUpgrading(true);
    try {
      const res = await fetch('/api/billing/create-portal-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Unable to open billing portal.');
      }
      if (data.url && typeof data.url === 'string' && data.url.startsWith('https://')) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      setBillingError(err.message || 'Failed to open billing portal.');
    } finally {
      setIsUpgrading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-neutral-950/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative w-full max-w-5xl bg-white border border-neutral-300 rounded-[2rem] overflow-hidden shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <button
              onClick={onClose}
              className="absolute top-6 right-6 p-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-full transition-all z-10"
            >
              <X size={24} />
            </button>

            <div className="grid md:grid-cols-12">
              {/* Left Side: Marketing */}
              <div className="md:col-span-5 p-8 md:p-10 bg-neutral-50/90 flex flex-col justify-center border-b md:border-b-0 md:border-r border-neutral-200">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-900 text-white text-[10px] font-bold uppercase tracking-widest mb-6 w-fit shadow-xs">
                  <Crown size={12} /> Enterprise Billing
                </div>
                <h2 className="text-3xl md:text-4xl font-display font-bold text-neutral-900 mb-5 leading-tight tracking-tight">
                  Unlock the full power of <span className="underline decoration-neutral-300">{BRANDING.appName}</span>
                </h2>
                <p className="text-neutral-600 text-sm mb-8 leading-relaxed">
                  Join fashion houses and enterprise brands using {BRANDING.appShortName} for autonomous model synthesis and virtual catalog production.
                </p>

                <div className="space-y-4">
                  <div className="flex items-center gap-3 text-neutral-800">
                    <div className="w-8 h-8 rounded-full bg-white border border-neutral-200 flex items-center justify-center shadow-xs">
                      <Star size={16} className="text-neutral-900" />
                    </div>
                    <span className="text-sm font-medium">Trusted by 500+ Fashion Brands</span>
                  </div>
                  <div className="flex items-center gap-3 text-neutral-800">
                    <div className="w-8 h-8 rounded-full bg-white border border-neutral-200 flex items-center justify-center shadow-xs">
                      <ShieldCheck size={16} className="text-emerald-600" />
                    </div>
                    <span className="text-sm font-medium">Verified Stripe Checkout &amp; Webhook Sync</span>
                  </div>
                </div>

                {currentPlan !== 'free' && (
                  <Button
                    variant="secondary"
                    className="mt-8 w-full text-xs uppercase tracking-wider"
                    loading={isUpgrading}
                    onClick={handleManageBilling}
                  >
                    <CreditCard size={14} /> Manage Existing Subscription
                  </Button>
                )}
              </div>

              {/* Right Side: Plans */}
              <div className="md:col-span-7 p-8 md:p-10 space-y-6 bg-white">
                {billingError && (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-2.5 text-xs text-red-700">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <div className="flex-1">{billingError}</div>
                  </div>
                )}

                <div className="grid gap-4">
                  {plans.map((plan) => (
                    <div
                      key={plan.name}
                      className={`p-5 rounded-2xl border transition-all duration-300 ${
                        plan.highlight
                          ? 'bg-neutral-50 border-neutral-900 shadow-md ring-1 ring-neutral-900'
                          : 'bg-white border-neutral-200 hover:border-neutral-300'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h3 className="text-lg font-bold text-neutral-900">{plan.name}</h3>
                          <p className="text-xs text-neutral-500">{plan.description}</p>
                        </div>
                        <div className="text-right">
                          <span className="text-2xl font-bold text-neutral-900">{plan.price}</span>
                          {plan.period && <span className="text-xs text-neutral-500 font-mono">{plan.period}</span>}
                        </div>
                      </div>

                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-4">
                        {plan.features.map((feature) => (
                          <li key={feature} className="flex items-center gap-2 text-xs text-neutral-700 font-medium">
                            <Check size={13} className={plan.highlight ? 'text-neutral-900 shrink-0' : 'text-neutral-400 shrink-0'} />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>

                      <Button
                        variant={plan.buttonVariant}
                        className="w-full text-xs uppercase tracking-wider"
                        disabled={plan.disabled || isUpgrading}
                        loading={isUpgrading && selectedPlan === plan.id}
                        onClick={() => {
                          if (plan.id === 'pro' || plan.id === 'enterprise') {
                            handleStartStripeCheckout(plan.id);
                          } else if (currentPlan !== 'free') {
                            handleManageBilling();
                          }
                        }}
                      >
                        {plan.highlight && <Zap size={16} />}
                        {plan.buttonText}
                      </Button>
                    </div>
                  ))}
                </div>

                <p className="text-[10px] text-center text-neutral-400 uppercase tracking-widest font-mono">
                  Server-verified Stripe billing • Cancel anytime
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
