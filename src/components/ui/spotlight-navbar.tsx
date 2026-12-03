"use client";

import React, { useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import { cn } from "@/lib/utils";
import { Cpu, Sparkles, User, LogOut, Check, FolderHeart } from "lucide-react";

export interface NavItem {
  id: string;
  label: string;
  badge?: string;
}

export interface SpotlightNavbarProps {
  currentStage: string;
  onSelectStage: (stage: string) => void;
  onOpenGpuModal: () => void;
  onOpenGallery?: () => void;
  galleryCount?: number;
  engineMode: "local" | "gemini";
  onToggleEngine: () => void;
  user?: any;
  onOpenAuth: () => void;
  onSignOut?: () => void;
  className?: string;
}

export function SpotlightNavbar({
  currentStage,
  onSelectStage,
  onOpenGpuModal,
  onOpenGallery,
  galleryCount = 0,
  engineMode,
  onToggleEngine,
  user,
  onOpenAuth,
  onSignOut,
  className,
}: SpotlightNavbarProps) {
  const navRef = useRef<HTMLDivElement>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const spotlightX = useRef(0);
  const ambienceX = useRef(0);

  const items: NavItem[] = [
    { id: "landing", label: "Overview" },
    { id: "stage1", label: "01 Model Studio", badge: "Synthesis" },
    { id: "stage2", label: "02 Photoshoot" },
    { id: "stage3", label: "03 Pose Pack" },
    { id: "stage4", label: "04 Social Ad" },
    { id: "stage5", label: "05 3D & Runway", badge: "Runway HD" },
  ];

  const activeIndex = Math.max(0, items.findIndex((i) => i.id === currentStage));

  // Spotlight mouse tracking (physics)
  useEffect(() => {
    if (!navRef.current) return;
    const nav = navRef.current;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = nav.getBoundingClientRect();
      const x = e.clientX - rect.left;
      setHoverX(x);
      spotlightX.current = x;
      nav.style.setProperty("--spotlight-x", `${x}px`);
    };

    const handleMouseLeave = () => {
      setHoverX(null);
      const activeEl = nav.querySelector<HTMLElement>(`[data-stage="${currentStage}"]`);
      if (activeEl) {
        const navRect = nav.getBoundingClientRect();
        const itemRect = activeEl.getBoundingClientRect();
        const targetX = itemRect.left - navRect.left + itemRect.width / 2;

        animate(spotlightX.current, targetX, {
          type: "spring",
          stiffness: 220,
          damping: 22,
          onUpdate: (v) => {
            spotlightX.current = v;
            nav.style.setProperty("--spotlight-x", `${v}px`);
          },
        });
      }
    };

    nav.addEventListener("mousemove", handleMouseMove);
    nav.addEventListener("mouseleave", handleMouseLeave);
    return () => {
      nav.removeEventListener("mousemove", handleMouseMove);
      nav.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [currentStage]);

  // Ambience indicator tracking active item
  useEffect(() => {
    if (!navRef.current) return;
    const nav = navRef.current;
    const activeEl = nav.querySelector<HTMLElement>(`[data-stage="${currentStage}"]`);

    if (activeEl) {
      const navRect = nav.getBoundingClientRect();
      const itemRect = activeEl.getBoundingClientRect();
      const targetX = itemRect.left - navRect.left + itemRect.width / 2;

      animate(ambienceX.current, targetX, {
        type: "spring",
        stiffness: 220,
        damping: 22,
        onUpdate: (v) => {
          ambienceX.current = v;
          nav.style.setProperty("--ambience-x", `${v}px`);
        },
      });
    }
  }, [currentStage]);

  return (
    <header className={cn("sticky top-0 z-50 w-full bg-white/92 backdrop-blur-md border-b border-neutral-200/80 transition-all", className)}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        
        {/* Brand Logo & Name */}
        <div
          onClick={() => onSelectStage("landing")}
          className="flex items-center gap-3 cursor-pointer group shrink-0"
        >
          <img
            src="/LogoVickyLive_01.png"
            alt="VP.ai Logo"
            className="w-9 h-9 rounded-lg object-contain transition-transform group-hover:scale-105"
          />
          <div className="flex flex-col">
            <span className="font-display font-extrabold text-sm tracking-tight text-neutral-900 flex items-center gap-1.5">
              VP.ai
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-800 border border-neutral-200">
                v2.0.1
              </span>
            </span>
            <span className="text-[9px] font-mono text-neutral-500 tracking-wider uppercase">
              Fashion AI Studio
            </span>
          </div>
        </div>

        {/* Central Spotlight Navbar Pill */}
        <nav
          ref={navRef}
          style={
            {
              "--spotlight-x": "0px",
              "--ambience-x": "0px",
              "--spotlight-color": "rgba(0, 0, 0, 0.05)",
              "--ambience-color": "rgba(23, 23, 23, 0.95)",
            } as React.CSSProperties
          }
          className={cn(
            "hidden lg:flex items-center h-11 px-2 rounded-full relative overflow-hidden",
            "bg-neutral-100/80 border border-neutral-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
          )}
        >
          <ul className="relative flex items-center h-full gap-1 z-10">
            {items.map((item, idx) => {
              const isActive = currentStage === item.id;
              return (
                <li key={item.id} className="relative h-full flex items-center">
                  <button
                    data-stage={item.id}
                    data-index={idx}
                    onClick={() => onSelectStage(item.id)}
                    className={cn(
                      "px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors duration-200 flex items-center gap-1.5",
                      isActive
                        ? "text-neutral-950 font-bold bg-white shadow-sm"
                        : "text-neutral-600 hover:text-neutral-900"
                    )}
                  >
                    <span>{item.label}</span>
                    {item.badge && (
                      <span
                        className={cn(
                          "text-[9px] font-mono px-1.5 py-0.2 rounded-full uppercase",
                          isActive
                            ? "bg-neutral-900 text-white"
                            : "bg-neutral-200/70 text-neutral-700"
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Moving Spotlight (Follows Mouse) */}
          <div
            className="pointer-events-none absolute bottom-0 left-0 w-full h-full z-[1] opacity-0 transition-opacity duration-300"
            style={{
              opacity: hoverX !== null ? 1 : 0,
              background: `
                radial-gradient(
                  120px circle at var(--spotlight-x) 100%, 
                  var(--spotlight-color) 0%, 
                  transparent 60%
                )
              `,
            }}
          />

          {/* Active State Ambience Line */}
          <div
            className="pointer-events-none absolute bottom-0 left-0 w-full h-[2px] z-[2]"
            style={{
              background: `
                radial-gradient(
                  60px circle at var(--ambience-x) 0%, 
                  var(--ambience-color) 0%, 
                  transparent 100%
                )
              `,
            }}
          />
        </nav>

        {/* Right Tools: Dedicated GPU Badge + Engine Toggle + User Auth */}
        <div className="flex items-center gap-2.5 shrink-0">
          
          {/* Live GPU Telemetry Badge */}
          <button
            onClick={onOpenGpuModal}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-neutral-200 hover:border-neutral-400 text-neutral-800 shadow-sm transition-all group"
            title="Open GPU Hardware Diagnostics"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <Cpu className="w-3.5 h-3.5 text-neutral-700 group-hover:rotate-45 transition-transform" />
            <div className="flex flex-col text-left">
              <span className="text-[10px] font-mono font-bold leading-none text-neutral-900">
                {engineMode === "local" ? "Studio Core" : "Cloud API"}
              </span>
              <span className="text-[8px] font-mono text-emerald-600 leading-none">
                Online
              </span>
            </div>
          </button>

          {/* Studio Media Library Button */}
          {onOpenGallery && (
            <button
              onClick={onOpenGallery}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-neutral-200 hover:border-neutral-400 text-neutral-800 shadow-sm transition-all"
              title="View Local Generated Images & Videos"
            >
              <FolderHeart className="w-3.5 h-3.5 text-neutral-700" />
              <span className="text-[10px] font-mono font-bold leading-none text-neutral-900">
                Library
              </span>
              {galleryCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-neutral-900 text-white text-[9px] font-mono leading-none">
                  {galleryCount}
                </span>
              )}
            </button>
          )}

          {/* Engine Mode Toggle (Local PC vs Cloud) */}
          <button
            onClick={onToggleEngine}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all border shadow-sm",
              engineMode === "local"
                ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                : "bg-neutral-100 border-neutral-300 text-neutral-800"
            )}
            title="Click to toggle between Studio Core and Cloud API"
          >
            {engineMode === "local" ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                <span className="text-[10px]">Studio Core</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3 text-neutral-600" />
                <span className="text-[10px]">Cloud API</span>
              </>
            )}
          </button>

          {/* Auth Button */}
          {user ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-neutral-100 border border-neutral-200 text-neutral-800 text-xs font-mono">
                <User className="w-3.5 h-3.5" />
                <span className="max-w-[80px] truncate">{user.displayName || user.email?.split("@")[0] || "User"}</span>
              </div>
              {onSignOut && (
                <button
                  onClick={onSignOut}
                  className="p-2 rounded-xl bg-white border border-neutral-200 hover:border-red-400 text-neutral-500 hover:text-red-500 transition-colors shadow-sm"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="px-3.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs tracking-tight transition-colors shadow-sm"
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      {/* Mobile Stages Bar */}
      <div className="lg:hidden flex items-center overflow-x-auto py-2 px-4 border-t border-neutral-200 bg-neutral-50 gap-2 no-scrollbar">
        {items.map((item) => {
          const isActive = currentStage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectStage(item.id)}
              className={cn(
                "shrink-0 px-3 py-1 rounded-full text-[11px] font-mono font-medium uppercase tracking-wider",
                isActive
                  ? "bg-neutral-900 text-white font-bold"
                  : "bg-white text-neutral-600 border border-neutral-200"
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}

export default SpotlightNavbar;
