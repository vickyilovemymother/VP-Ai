import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  X, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  Maximize2, 
  Minimize2, 
  ChevronLeft, 
  ChevronRight, 
  Download,
  Sparkles,
  Loader2
} from 'lucide-react';

export interface MediaReviewItem {
  id?: string;
  url: string;
  type?: 'image' | 'video';
  title?: string;
  subtitle?: string;
}

interface MediaReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: MediaReviewItem[];
  initialIndex?: number;
  onDownload?: (item: MediaReviewItem) => void;
  onUpscale?: (item: MediaReviewItem, multiplier: number) => Promise<void>;
}

export const MediaReviewModal: React.FC<MediaReviewModalProps> = ({
  isOpen,
  onClose,
  items,
  initialIndex = 0,
  onDownload,
  onUpscale
}) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isUpscaling, setIsUpscaling] = useState(false);
  const [upscaleMult, setUpscaleMult] = useState(4);
  const [upscaleSuccess, setUpscaleSuccess] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Sync initial index
  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(Math.max(0, Math.min(initialIndex, items.length - 1)));
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, [isOpen, initialIndex, items.length]);

  const currentItem = items[currentIndex];
  const isVideo = currentItem?.type === 'video' || 
    (typeof currentItem?.url === 'string' && (
      currentItem.url.endsWith('.mp4') || 
      currentItem.url.endsWith('.webm') || 
      currentItem.url.includes('/videos/')
    ));

  // Reset zoom & pan when switching items
  const handleIndexChange = useCallback((newIndex: number) => {
    setCurrentIndex(newIndex);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handlePrev = useCallback(() => {
    if (items.length <= 1) return;
    const newIdx = (currentIndex - 1 + items.length) % items.length;
    handleIndexChange(newIdx);
  }, [currentIndex, items.length, handleIndexChange]);

  const handleNext = useCallback(() => {
    if (items.length <= 1) return;
    const newIdx = (currentIndex + 1) % items.length;
    handleIndexChange(newIdx);
  }, [currentIndex, items.length, handleIndexChange]);

  const handleZoomIn = () => {
    setZoom(prev => Math.min(5, Math.round((prev + 0.25) * 100) / 100));
  };

  const handleZoomOut = () => {
    setZoom(prev => {
      const next = Math.max(0.5, Math.round((prev - 0.25) * 100) / 100);
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      setZoom(prev => Math.min(5, Math.round((prev + 0.15) * 100) / 100));
    } else {
      setZoom(prev => {
        const next = Math.max(0.5, Math.round((prev - 0.15) * 100) / 100);
        if (next <= 1) setPan({ x: 0, y: 0 });
        return next;
      });
    }
  };

  // Drag / Pan handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || zoom <= 1) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === '+' || e.key === '=') {
        handleZoomIn();
      } else if (e.key === '-') {
        handleZoomOut();
      } else if (e.key === '0') {
        handleResetZoom();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handlePrev, handleNext, onClose]);

  if (!isOpen || !currentItem) return null;

  return (
    <div 
      ref={containerRef}
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col select-none overflow-hidden"
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-6 py-4 bg-neutral-950/70 border-b border-white/10 z-20">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-white/50 bg-white/10 px-2.5 py-1 rounded-md">
            {currentIndex + 1} / {items.length}
          </span>
          {currentItem.title && (
            <p className="text-sm font-semibold text-white/90 truncate max-w-md">
              {currentItem.title}
            </p>
          )}
          {currentItem.subtitle && (
            <span className="text-xs text-white/40 hidden md:inline truncate max-w-xs">
              {currentItem.subtitle}
            </span>
          )}
        </div>

        {/* Toolbar Controls */}
        <div className="flex items-center gap-1.5 md:gap-2">
          {/* Zoom Out */}
          <button
            onClick={handleZoomOut}
            disabled={zoom <= 0.5}
            title="Zoom Out (-)"
            className="p-2 text-white/70 hover:text-white bg-white/5 hover:bg-white/15 rounded-xl transition-all disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ZoomOut size={18} />
          </button>

          {/* Zoom Level Indicator / Reset */}
          <button
            onClick={handleResetZoom}
            title="Reset Zoom (Fit to Screen / 0)"
            className="px-2.5 py-1.5 text-xs font-mono font-bold text-white/80 bg-white/10 hover:bg-white/20 rounded-xl transition-all"
          >
            {Math.round(zoom * 100)}%
          </button>

          {/* Zoom In */}
          <button
            onClick={handleZoomIn}
            disabled={zoom >= 5}
            title="Zoom In (+)"
            className="p-2 text-white/70 hover:text-white bg-white/5 hover:bg-white/15 rounded-xl transition-all disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ZoomIn size={18} />
          </button>

          {/* Reset Zoom Icon */}
          <button
            onClick={handleResetZoom}
            title="Fit to Screen"
            className="p-2 text-white/70 hover:text-white bg-white/5 hover:bg-white/15 rounded-xl transition-all"
          >
            <RotateCcw size={18} />
          </button>

          <div className="w-px h-5 bg-white/15 mx-1" />

          {/* Upscale with SeedVR2 7B Independent Button */}
          {!isVideo && onUpscale && currentItem?.url && (
            <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-xl border border-white/10">
              <select
                value={upscaleMult}
                onChange={(e) => setUpscaleMult(Number(e.target.value))}
                disabled={isUpscaling}
                className="bg-transparent text-white text-[11px] font-mono font-bold px-1.5 py-1 rounded-lg outline-none cursor-pointer hover:bg-white/10"
                title="Select Scale Multiplier"
              >
                <option value={2} className="bg-neutral-900 text-white">2x</option>
                <option value={4} className="bg-neutral-900 text-white">4x (Default)</option>
                <option value={8} className="bg-neutral-900 text-white">8x (Max)</option>
              </select>
              <button
                onClick={async () => {
                  if (isUpscaling) return;
                  setIsUpscaling(true);
                  setUpscaleSuccess(false);
                  try {
                    await onUpscale(currentItem, upscaleMult);
                    setUpscaleSuccess(true);
                    setTimeout(() => setUpscaleSuccess(false), 3000);
                  } catch (err) {
                    console.error("Upscale failed:", err);
                  } finally {
                    setIsUpscaling(false);
                  }
                }}
                disabled={isUpscaling}
                title={`Enhance resolution with Ultra-HD Neural Upscaler (${upscaleMult}x)`}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 transition-all disabled:opacity-50"
              >
                {isUpscaling ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Upscaling...</span>
                  </>
                ) : upscaleSuccess ? (
                  <>
                    <Sparkles size={13} className="text-emerald-400" />
                    <span>Upscaled!</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={13} />
                    <span>Upscale Image</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Fullscreen Toggle */}
          <button
            onClick={toggleFullscreen}
            title="Toggle Fullscreen (F)"
            className="p-2 text-white/70 hover:text-white bg-white/5 hover:bg-white/15 rounded-xl transition-all"
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>

          {/* Download Button */}
          {onDownload && (
            <button
              onClick={() => onDownload(currentItem)}
              title="Download Original"
              className="p-2 text-white/70 hover:text-white bg-white/5 hover:bg-white/15 rounded-xl transition-all"
            >
              <Download size={18} />
            </button>
          )}

          {/* Close Button */}
          <button
            onClick={onClose}
            title="Close (Esc)"
            className="p-2 text-white/70 hover:text-white bg-red-500/20 hover:bg-red-500/40 rounded-xl transition-all ml-1 text-red-300"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Main Canvas Viewport */}
      <div 
        className="flex-1 relative flex items-center justify-center overflow-hidden cursor-default"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        style={{ cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default' }}
      >
        {/* Navigation Previous Button */}
        {items.length > 1 && (
          <button
            onClick={handlePrev}
            title="Previous (Left Arrow)"
            className="absolute left-6 top-1/2 -translate-y-1/2 z-30 p-3.5 bg-black/60 hover:bg-white/20 text-white rounded-full backdrop-blur-md border border-white/15 transition-all shadow-2xl hover:scale-110 active:scale-95"
          >
            <ChevronLeft size={28} />
          </button>
        )}

        {/* Media Container */}
        <div 
          className="relative max-w-full max-h-full flex items-center justify-center p-4 transition-transform duration-100 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center'
          }}
        >
          {isVideo ? (
            <div className="relative max-h-[85vh] max-w-[85vw] flex items-center justify-center">
              <video
                ref={videoRef}
                src={currentItem.url}
                controls
                autoPlay
                loop
                playsInline
                className="max-h-[85vh] max-w-[85vw] rounded-2xl shadow-2xl object-contain bg-black"
              />
            </div>
          ) : (
            <img
              src={currentItem.url}
              alt={currentItem.title || "Preview"}
              className="max-h-[85vh] max-w-[85vw] rounded-2xl shadow-2xl object-contain pointer-events-none select-none"
              draggable={false}
            />
          )}
        </div>

        {/* Navigation Next Button */}
        {items.length > 1 && (
          <button
            onClick={handleNext}
            title="Next (Right Arrow)"
            className="absolute right-6 top-1/2 -translate-y-1/2 z-30 p-3.5 bg-black/60 hover:bg-white/20 text-white rounded-full backdrop-blur-md border border-white/15 transition-all shadow-2xl hover:scale-110 active:scale-95"
          >
            <ChevronRight size={28} />
          </button>
        )}
      </div>

      {/* Bottom Hint / Info Bar */}
      <div className="px-6 py-2.5 bg-neutral-950/70 border-t border-white/10 flex items-center justify-between text-[11px] text-white/40 font-mono">
        <div className="flex items-center gap-4">
          <span>Scroll to zoom</span>
          <span>•</span>
          <span>Drag to pan when zoomed</span>
          <span>•</span>
          <span>Arrow keys to browse</span>
        </div>
        <div className="flex items-center gap-2">
          {zoom > 1 && (
            <span className="text-emerald-400 font-bold">
              Zoomed {Math.round(zoom * 100)}%
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
