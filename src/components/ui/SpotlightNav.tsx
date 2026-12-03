import React, { useState } from 'react';
import { Cpu, Cloud, User, LogOut } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { BRANDING } from '../../config/branding';

interface SpotlightNavProps {
  currentStage: string;
  onSelectStage: (stage: string) => void;
  onOpenGpuModal: () => void;
  engineMode: 'local' | 'gemini';
  onToggleEngine: () => void;
  user?: any;
  onOpenAuth: () => void;
  onSignOut?: () => void;
}

export const SpotlightNav: React.FC<SpotlightNavProps> = ({
  currentStage,
  onSelectStage,
  onOpenGpuModal,
  engineMode,
  onToggleEngine,
  user,
  onOpenAuth,
  onSignOut,
}) => {
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);

  const stages = [
    { id: 'landing', label: 'Overview' },
    { id: 'stage1', label: '01 Model Studio' },
    { id: 'stage2', label: '02 Photoshoot' },
    { id: 'stage3', label: '03 Pose Library' },
    { id: 'stage4', label: '04 Virtual Try-On' },
    { id: 'stage5', label: '05 3D & Runway Video' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-neutral-950/85 backdrop-blur-xl border-b border-neutral-800/80 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand Logo & Name */}
        <div 
          onClick={() => onSelectStage('landing')}
          className="flex items-center gap-3 cursor-pointer group shrink-0"
        >
          <img 
            src="/LogoVickyLive_01.png" 
            alt="VP.ai Logo" 
            className="w-8 h-8 rounded-lg object-contain transition-transform group-hover:scale-105"
          />
          <div className="flex flex-col">
            <span className="font-display font-extrabold text-sm tracking-tight text-white flex items-center gap-1.5">
              VP.ai
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-400/10 text-cyan-400 border border-cyan-400/20">
                v2.0.1
              </span>
            </span>
            <span className="text-[9px] font-mono text-neutral-400 tracking-widest uppercase">
              Fashion AI Studio
            </span>
          </div>
        </div>

        {/* Central Stage Navigation Tabs */}
        <nav className="hidden lg:flex items-center gap-1 bg-neutral-900/60 border border-neutral-800/80 p-1 rounded-full relative">
          {stages.map((stg) => {
            const isActive = currentStage === stg.id;
            return (
              <button
                key={stg.id}
                onClick={() => onSelectStage(stg.id)}
                onMouseEnter={() => setHoveredTab(stg.id)}
                onMouseLeave={() => setHoveredTab(null)}
                className={`relative px-3.5 py-1.5 rounded-full text-xs font-mono tracking-wider uppercase transition-colors z-10 ${
                  isActive
                    ? 'text-neutral-950 font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {/* Active Indicator Pill */}
                {isActive && (
                  <span className="absolute inset-0 bg-white rounded-full -z-10 shadow-sm" />
                )}
                {/* Hover Indicator */}
                {!isActive && hoveredTab === stg.id && (
                  <span className="absolute inset-0 bg-neutral-800/70 rounded-full -z-10 transition-all" />
                )}
                {stg.label}
              </button>
            );
          })}
        </nav>

        {/* Right Action Tools: GPU Status + Engine Switch + Auth */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Live GPU Telemetry Badge */}
          <button
            onClick={onOpenGpuModal}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-neutral-700 text-neutral-200 transition-all group"
            title="Open Hardware Diagnostics"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <Cpu className="w-3.5 h-3.5 text-neutral-400 group-hover:rotate-45 transition-transform" />
            <span className="text-[10px] font-mono font-bold leading-none text-neutral-200">
              Studio GPU
            </span>
          </button>

          {/* Engine Mode Toggle */}
          <button
            onClick={onToggleEngine}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all border ${
              engineMode === 'local'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-neutral-900 border-neutral-800 text-neutral-400'
            }`}
            title="Switch between Dedicated Studio GPU and Enterprise Cloud API"
          >
            {engineMode === 'local' ? (
              <>
                <Cpu className="w-3 h-3 text-emerald-400" />
                <span className="text-[10px]">Studio GPU</span>
              </>
            ) : (
              <>
                <Cloud className="w-3 h-3 text-neutral-400" />
                <span className="text-[10px]">Cloud API</span>
              </>
            )}
          </button>

          {/* Auth Button */}
          {user ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-200 text-xs font-mono">
                <User className="w-3.5 h-3.5 text-neutral-400" />
                <span className="max-w-[80px] truncate">{user.displayName || user.email?.split('@')[0] || 'User'}</span>
              </div>
              {onSignOut && (
                <button
                  onClick={onSignOut}
                  className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-red-500/50 text-neutral-400 hover:text-red-400 transition-colors"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-neutral-200 text-neutral-950 font-bold text-xs tracking-wider uppercase transition-colors"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default SpotlightNav;
