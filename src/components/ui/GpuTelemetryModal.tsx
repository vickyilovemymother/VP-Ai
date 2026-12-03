"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cpu, Zap, Activity, RefreshCw, X, Check, Cloud } from "lucide-react";
import { fetchComfyGpuStats, setGenerationMode, getGenerationMode } from "../../services/geminiService";
import { BRANDING } from "../../config/branding";

export interface GpuTelemetryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onModeChange?: (mode: "local" | "gemini") => void;
}

export const GpuTelemetryModal: React.FC<GpuTelemetryModalProps> = ({ isOpen, onClose, onModeChange }) => {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [currentMode, setCurrentModeState] = useState<"local" | "gemini">(getGenerationMode());

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await fetchComfyGpuStats();
      setStats(data);
    } catch {
      // offline fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadStats();
      setCurrentModeState(getGenerationMode());
    }
  }, [isOpen]);

  const handleSelectMode = (mode: "local" | "gemini") => {
    setGenerationMode(mode);
    setCurrentModeState(mode);
    onModeChange?.(mode);
  };

  if (!isOpen) return null;

  const vramPercent = stats ? stats.vramPercent : 11;
  const isConnected = stats ? stats.connected : false;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm"
        />

        {/* Modal Window (White & Grey Minimalist) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-2xl bg-white border border-neutral-200 rounded-3xl shadow-2xl overflow-hidden p-6 md:p-8 z-10 text-neutral-900"
        >
          {/* Header */}
          <div className="flex items-start justify-between pb-6 border-b border-neutral-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-neutral-100 border border-neutral-200 flex items-center justify-center text-neutral-800">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold font-display tracking-tight text-neutral-900 flex items-center gap-2">
                  AI Acceleration Engine Telemetry
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    isConnected ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-amber-50 text-amber-700 border border-amber-200"
                  }`}>
                    {isConnected ? "Dedicated GPU Ready" : "Standby Mode"}
                  </span>
                </h3>
                <p className="text-xs font-mono text-neutral-500 mt-0.5">
                  {BRANDING.engines.coreWorkflowShort} Architecture // Dedicated CUDA Acceleration
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={loadStats}
                disabled={loading}
                className="p-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-600 transition-colors"
                title="Refresh Telemetry"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                onClick={onClose}
                className="p-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-600 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Engine Selector */}
          <div className="my-6">
            <label className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 block mb-3">
              Active Processing Engine
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Local GPU Option */}
              <div
                onClick={() => handleSelectMode("local")}
                className={`cursor-pointer p-4 rounded-2xl border transition-all ${
                  currentMode === "local"
                    ? "bg-neutral-50 border-neutral-900 shadow-sm ring-1 ring-neutral-900"
                    : "bg-white border-neutral-200 hover:border-neutral-300"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="flex items-center gap-2 text-sm font-bold text-neutral-900">
                    <Zap className="w-4 h-4 text-emerald-600" />
                    Dedicated Studio GPU
                  </span>
                  {currentMode === "local" && (
                    <span className="w-5 h-5 rounded-full bg-neutral-900 text-white flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Direct on-premise hardware acceleration. Zero external data transmission, high privacy, up to 8K neural synthesis.
                </p>
                <div className="mt-3 flex items-center gap-2 text-[10px] font-mono text-neutral-700">
                  <span className="font-semibold text-emerald-700">24 GB VRAM</span>
                  <span>•</span>
                  <span>{BRANDING.engines.modelGeneratorBadge} + {BRANDING.engines.videoEngineBadge}</span>
                </div>
              </div>

              {/* Cloud API Option */}
              <div
                onClick={() => handleSelectMode("gemini")}
                className={`cursor-pointer p-4 rounded-2xl border transition-all ${
                  currentMode === "gemini"
                    ? "bg-neutral-50 border-neutral-900 shadow-sm ring-1 ring-neutral-900"
                    : "bg-white border-neutral-200 hover:border-neutral-300"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="flex items-center gap-2 text-sm font-bold text-neutral-900">
                    <Cloud className="w-4 h-4 text-neutral-700" />
                    {BRANDING.engines.cloudServiceShort}
                  </span>
                  {currentMode === "gemini" && (
                    <span className="w-5 h-5 rounded-full bg-neutral-900 text-white flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Enterprise cloud-hosted AI intelligence. Instant fallback when working away from dedicated local studio hardware.
                </p>
                <div className="mt-3 flex items-center gap-2 text-[10px] font-mono text-neutral-700">
                  <span>Server Fallback</span>
                  <span>•</span>
                  <span>Zero Local Load</span>
                </div>
              </div>
            </div>
          </div>

          {/* Hardware Telemetry Display */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-2xl p-5 mb-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-neutral-600 uppercase tracking-wider flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                VRAM Allocation ({stats?.gpuName || "Dedicated NVIDIA GeForce RTX Workstation"})
              </span>
              <span className="text-xs font-mono font-bold text-neutral-900">
                {stats ? `${stats.vramUsedGB} GB / ${stats.vramTotalGB} GB` : "2.7 GB / 24.0 GB"} ({stats ? `${stats.vramFreeGB} GB Free` : "21.3 GB Free"})
              </span>
            </div>

            {/* VRAM Progress Bar */}
            <div className="w-full h-2.5 bg-neutral-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-neutral-900 transition-all duration-700 rounded-full"
                style={{ width: `${Math.max(8, vramPercent)}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-neutral-200 text-center">
              <div>
                <span className="text-[10px] font-mono text-neutral-500 uppercase">System RAM</span>
                <p className="text-sm font-bold font-mono text-neutral-900">{stats ? `${stats.systemRamTotalGB} GB` : "128 GB"}</p>
              </div>
              <div>
                <span className="text-[10px] font-mono text-neutral-500 uppercase">Engine Kernel</span>
                <p className="text-sm font-bold font-mono text-neutral-900">{stats?.comfyVersion ? `v${stats.comfyVersion}` : "v2.1.0"}</p>
              </div>
              <div>
                <span className="text-[10px] font-mono text-neutral-500 uppercase">Queue Depth</span>
                <p className="text-sm font-bold font-mono text-neutral-900">{stats ? `${stats.queueRemaining} Jobs` : "0 Jobs"}</p>
              </div>
            </div>
          </div>

          {/* Installed Local Models */}
          <div>
            <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 block mb-2">
              Registered Neural Engines (Dedicated Enterprise Studio Core)
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono text-neutral-700">
              <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="truncate">{BRANDING.engines.modelGenerator}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="truncate">{BRANDING.engines.videoEngine}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="truncate">{BRANDING.engines.upscaler}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="truncate">{BRANDING.engines.poseEngine}</span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-6 pt-4 border-t border-neutral-100 flex justify-end">
            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-full bg-neutral-900 text-white font-medium text-sm hover:bg-neutral-800 transition-colors shadow-sm"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default GpuTelemetryModal;
