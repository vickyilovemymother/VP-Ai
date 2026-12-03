import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Video, Sparkles, Play, Layers, Download, RefreshCw, Cpu, Check, MoveHorizontal } from 'lucide-react';
import { analyzeImageForVideo, generateVideoPrompt } from '../../services/videoService';
import { getAuthToken } from '../../services/authService';
import { GenerateButton } from '../ui/generate-button';
import { AnimatedButton } from '../ui/animated-button';
import { BRANDING } from '../../config/branding';

interface Stage5RunwayVideoProps {
  initialImage?: string | null;
  engineMode: 'local' | 'gemini';
  onOpenGpuModal: () => void;
}

export const Stage5RunwayVideo: React.FC<Stage5RunwayVideoProps> = ({
  initialImage,
  engineMode,
  onOpenGpuModal,
}) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(initialImage || null);
  const [runwayStyle, setRunwayStyle] = useState<string>('Haute Couture Runway Walk');
  const [videoPrompt, setVideoPrompt] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [sliderPos, setSliderPos] = useState(50);

  const runwayStyles = [
    { id: 'runway', label: 'Runway Walk', desc: 'Slow, confident runway stride with flowing garment drape' },
    { id: 'spin', label: '360° Studio Spin', desc: 'Full rotational spin highlighting garment drape from all angles' },
    { id: 'pan', label: 'Fabric Macro Pan', desc: 'Close-up slow pan highlighting weave, texture, and light speculars' },
    { id: 'cinematic', label: 'Cinematic Slow-Mo', desc: 'Dramatic slow motion with dynamic studio spotlighting' },
  ];

  const handleGeneratePrompt = async () => {
    if (!selectedImage) return;
    setIsAnalyzing(true);
    try {
      const analysis = await analyzeImageForVideo(selectedImage);
      const prompt = generateVideoPrompt(analysis, { mode: 'fashion', style: runwayStyle });
      setVideoPrompt(prompt);
    } catch {
      setVideoPrompt(`[RUNWAY MOTION] Haute Couture fashion video of the model. The model walks forward with elegance and confidence, garments draping with realistic cloth physics. Cinematic 4K studio lighting, slow motion, shallow depth of field, Vogue aesthetic.`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateVideo = async () => {
    if (!selectedImage) return;
    setIsGenerating(true);
    try {
      const finalPrompt = videoPrompt || `Fashion runway walk, cinematic lighting, 8k resolution.`;
      const token = await getAuthToken();
      
      const res = await fetch('/api/comfy/generate-video', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ imageBase64: selectedImage, prompt: finalPrompt })
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json();
        const video = data.videoUrl || data.streamUrl || data.url;
        if (video) {
          setGeneratedVideoUrl(video);
        } else {
          throw new Error("No video output received from Cinematic Runway Video Engine");
        }
      } else {
        const errData = res ? await res.json().catch(() => null) : null;
        throw new Error(errData?.error || errData?.details || "Failed to generate video on Dedicated Studio GPU");
      }
    } catch (err: any) {
      alert(`Generation note: ${err.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Stage Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-neutral-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono font-bold tracking-widest px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-200 uppercase">
              STAGE 05 // RUNWAY MOTION & 3D MESH
            </span>
            <span className="text-xs font-mono text-neutral-500">• {BRANDING.engines.videoEngine}</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-display font-extrabold text-neutral-900 tracking-tight">
            Cinematic Runway Video &amp; 3D Topology
          </h2>
          <p className="text-sm text-neutral-600 mt-1 max-w-2xl">
            Transform still fashion photoshoots into motion video with garment physics and inspect 3D wireframe topology.
          </p>
        </div>

        {/* Engine Status pill */}
        <button
          onClick={onOpenGpuModal}
          className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border border-neutral-200 hover:border-neutral-400 text-xs font-mono text-neutral-800 shadow-sm self-start md:self-auto transition-all"
        >
          <Cpu className="w-4 h-4 text-neutral-700" />
          <span>Engine: <strong className="text-neutral-900">{engineMode === 'local' ? BRANDING.engines.videoEngineBadge : BRANDING.engines.cloudServiceShort}</strong></span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Input and Parameters (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Source Image Selector */}
          <div className="bg-white border border-neutral-200 rounded-3xl p-6 shadow-sm">
            <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-800 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-neutral-900" />
              1. Source Photoshoot Image
            </h3>

            {selectedImage ? (
              <div className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-100">
                <img
                  src={selectedImage}
                  alt="Source for Video"
                  className="w-full h-full object-cover"
                />
                <button
                  onClick={() => setSelectedImage(null)}
                  className="absolute top-3 right-3 px-3 py-1 rounded-full bg-white/90 text-xs font-mono text-neutral-800 border border-neutral-200 hover:bg-white shadow-sm backdrop-blur-md"
                >
                  Change
                </button>
              </div>
            ) : (
              <label className="border-2 border-dashed border-neutral-300 hover:border-neutral-400 rounded-2xl aspect-[3/4] flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-colors bg-neutral-50/50">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (ev) => setSelectedImage(ev.target?.result as string);
                      reader.readAsDataURL(file);
                    }
                  }}
                />
                <div className="w-12 h-12 rounded-2xl bg-white border border-neutral-200 flex items-center justify-center text-neutral-600 mb-3 shadow-sm">
                  <Video className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-neutral-900">Upload Still Photoshoot</p>
                <p className="text-xs text-neutral-500 mt-1">PNG or JPG up to 20MB</p>
              </label>
            )}
          </div>

          {/* Runway Motion Style */}
          <div className="bg-white border border-neutral-200 rounded-3xl p-6 shadow-sm">
            <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-800 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-neutral-900" />
              2. Camera &amp; Runway Choreography
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {runwayStyles.map((st) => (
                <button
                  key={st.id}
                  onClick={() => setRunwayStyle(st.label)}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    runwayStyle === st.label
                      ? 'bg-neutral-50 border-neutral-900 text-neutral-900 shadow-sm ring-1 ring-neutral-900'
                      : 'bg-white border-neutral-200 text-neutral-600 hover:border-neutral-300'
                  }`}
                >
                  <p className="text-xs font-bold text-neutral-900">{st.label}</p>
                  <p className="text-[10px] text-neutral-500 mt-1 leading-snug">{st.desc}</p>
                </button>
              ))}
            </div>

            {/* Prompt Actions */}
            <div className="mt-4 pt-4 border-t border-neutral-200">
              <AnimatedButton
                onClick={handleGeneratePrompt}
                disabled={!selectedImage || isAnalyzing}
                className="w-full py-2.5 text-xs font-mono uppercase tracking-wider"
              >
                {isAnalyzing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-neutral-700 mr-2" />
                    Analyzing Fabric &amp; Silhouette...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-neutral-700 mr-2" />
                    Auto-Generate Video Prompt
                  </>
                )}
              </AnimatedButton>

              {videoPrompt && (
                <textarea
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  rows={3}
                  className="mt-3 w-full bg-neutral-50 border border-neutral-200 rounded-xl p-3 text-xs text-neutral-800 font-mono focus:border-neutral-400 outline-none"
                  placeholder="Custom video choreography instructions..."
                />
              )}
            </div>

            {/* VengeanceUI Generate Button */}
            <div className="mt-5 flex justify-center">
              <GenerateButton
                onClick={handleGenerateVideo}
                disabled={!selectedImage || isGenerating}
                isGenerating={isGenerating}
                className="w-full justify-center"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Video Output & 3D Topology Inspection (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Runway Video Viewer */}
          <div className="bg-white border border-neutral-200 rounded-3xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-800 flex items-center gap-2">
                <Video className="w-4 h-4 text-neutral-700" />
                Runway Video Output
              </h3>
              {generatedVideoUrl && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-widest font-bold">
                  1080p // 60 FPS
                </span>
              )}
            </div>

            {generatedVideoUrl ? (
              <div className="space-y-4">
                <div className="relative aspect-[16/9] w-full rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-900">
                  <video
                    key={generatedVideoUrl}
                    src={generatedVideoUrl}
                    controls
                    autoPlay
                    muted
                    playsInline
                    preload="auto"
                    className="w-full h-full object-cover"
                    onLoadedData={(e) => {
                      (e.target as HTMLVideoElement).play().catch(() => {});
                    }}
                  />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-mono text-neutral-500">
                    Engine: {engineMode === 'local' ? BRANDING.engines.videoEngine : BRANDING.engines.cloudServiceShort}
                  </span>
                  <a
                    href={generatedVideoUrl}
                    download="runway-video.mp4"
                    className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-mono font-bold flex items-center gap-2 shadow-sm"
                  >
                    <Download className="w-4 h-4" /> Download MP4
                  </a>
                </div>
              </div>
            ) : (
              <div className="aspect-[16/9] w-full rounded-2xl border border-neutral-200 bg-neutral-50 flex flex-col items-center justify-center p-8 text-center text-neutral-500">
                <Video className="w-10 h-10 mb-2 opacity-30 text-neutral-400" />
                <p className="text-sm font-bold text-neutral-800">Runway Video Output</p>
                <p className="text-xs text-neutral-500 mt-1 max-w-sm">
                  Upload or select a photoshoot on the left and click "Generate" to render fluid fabric motion on your dedicated studio engine.
                </p>
              </div>
            )}
          </div>

          {/* Interactive 3D Mesh Topology Comparison */}
          <div className="bg-white border border-neutral-200 rounded-3xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-800 flex items-center gap-2">
                <Layers className="w-4 h-4 text-neutral-700" />
                Interactive 3D Mesh Inspection
              </h3>
              <span className="text-[10px] font-mono text-neutral-500 uppercase">
                Drag to inspect wireframe
              </span>
            </div>
            
            <div
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.clientX - rect.left;
                setSliderPos(Math.max(5, Math.min(95, (x / rect.width) * 100)));
              }}
              className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden cursor-ew-resize select-none border border-neutral-200 bg-neutral-100"
            >
              {/* After: Photorealistic Render */}
              <img
                src="/assets/images/portfolio/pipeline_execution/after.png"
                alt="Render"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                onError={(e: any) => {
                  e.target.src = "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&auto=format&fit=crop";
                }}
              />
              <span className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-white/95 text-neutral-900 border border-neutral-200 shadow-sm pointer-events-none">
                PBR Surface
              </span>

              {/* Before: Wireframe Topology with Clip Path */}
              <img
                src="/assets/images/portfolio/pipeline_execution/before.png"
                alt="Topology"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={{ clipPath: `polygon(0 0, ${sliderPos}% 0, ${sliderPos}% 100%, 0 100%)` }}
                onError={(e: any) => {
                  e.target.src = "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?w=800&auto=format&fit=crop";
                }}
              />
              <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-neutral-900 text-white shadow-sm pointer-events-none">
                Wireframe Topology
              </span>

              {/* Handle */}
              <div
                className="absolute inset-y-0 w-0.5 bg-neutral-900 shadow-lg pointer-events-none z-20"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white border border-neutral-300 text-neutral-900 flex items-center justify-center shadow-md">
                  <MoveHorizontal className="w-3.5 h-3.5 text-neutral-800" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Stage5RunwayVideo;