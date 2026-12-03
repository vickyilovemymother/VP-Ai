import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FolderHeart, 
  X, 
  Download, 
  Trash2, 
  Play, 
  RefreshCw, 
  Image as ImageIcon, 
  UserCheck 
} from 'lucide-react';
import { fetchStudioHistory, deleteStudioHistoryItem } from '../services/geminiService';

export interface StudioMediaItem {
  id: string;
  type: 'model' | 'photoshoot' | 'video' | 'upload';
  filename: string;
  url: string;
  image?: string;
  videoUrl?: string;
  prompt: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

interface StudioMediaGalleryProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectAsModel?: (item: StudioMediaItem) => void;
  refreshTrigger?: number;
}

export const StudioMediaGallery: React.FC<StudioMediaGalleryProps> = ({
  isOpen,
  onClose,
  onSelectAsModel,
  refreshTrigger = 0
}) => {
  const [items, setItems] = useState<StudioMediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'model' | 'photoshoot' | 'video'>('all');
  const [previewItem, setPreviewItem] = useState<StudioMediaItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const data = await fetchStudioHistory();
      setItems(data || []);
    } catch (err) {
      console.error('Failed to load gallery history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadHistory();
    }
  }, [isOpen, refreshTrigger]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId(null), 3500);
      return;
    }

    try {
      const ok = await deleteStudioHistoryItem(id);
      if (ok) {
        setItems(prev => prev.filter(i => i.id !== id));
        if (previewItem?.id === id) setPreviewItem(null);
      }
    } catch (err) {
      console.error('Failed to delete item:', err);
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const handleDownload = (item: StudioMediaItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const downloadUrl = item.videoUrl || item.url || item.image;
    if (!downloadUrl) return;

    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = item.filename || `${item.type}_${Date.now()}.${item.type === 'video' ? 'mp4' : 'png'}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredItems = items.filter(item => {
    if (filter === 'all') return true;
    return item.type === filter;
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="w-full max-w-6xl max-h-[90vh] bg-white border border-neutral-200/90 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="p-6 border-b border-neutral-200/90 flex items-center justify-between bg-neutral-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-neutral-900 text-white flex items-center justify-center shadow-xs">
              <FolderHeart size={20} />
            </div>
            <div>
              <h2 className="text-xl font-display font-extrabold text-neutral-900 flex items-center gap-2">
                Studio Media Library &amp; Outputs
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-800 uppercase">
                  {items.length} Files Saved
                </span>
              </h2>
              <p className="text-xs text-neutral-500 font-sans">
                Persistent local storage at <code className="text-neutral-800 font-mono text-[11px] bg-neutral-100 px-1.5 py-0.5 rounded">studio_storage/media/</code> (Secure On-Premise)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadHistory}
              disabled={loading}
              className="p-2 rounded-xl bg-white border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:border-neutral-300 transition-colors shadow-xs"
              title="Refresh Gallery"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white border border-neutral-200 text-neutral-500 hover:text-neutral-900 hover:border-neutral-300 transition-colors shadow-xs"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Filters bar */}
        <div className="px-6 py-3 border-b border-neutral-200 bg-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 bg-neutral-100 p-1 rounded-xl">
            {(['all', 'model', 'photoshoot', 'video'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  filter === tab
                    ? 'bg-white text-neutral-950 font-bold shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {tab === 'all' ? 'All Outputs' : tab === 'model' ? 'Models' : tab === 'photoshoot' ? 'Photoshoots' : 'Runway Videos'}
                <span className="ml-1.5 text-[10px] opacity-70">
                  ({tab === 'all' ? items.length : items.filter(i => i.type === tab).length})
                </span>
              </button>
            ))}
          </div>

          <div className="text-xs font-mono text-neutral-500">
            Dedicated High-Performance GPU • Ultra-HD Studio Media Outputs
          </div>
        </div>

        {/* Gallery Content Grid */}
        <div className="flex-1 overflow-y-auto p-6 bg-neutral-50/50">
          {loading && items.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center gap-3">
              <RefreshCw className="animate-spin text-neutral-400" size={32} />
              <p className="text-sm font-medium text-neutral-600">Loading generated media...</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center border-2 border-dashed border-neutral-300 rounded-3xl bg-white p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-neutral-100 flex items-center justify-center text-neutral-400 mb-3">
                <ImageIcon size={28} />
              </div>
              <h3 className="text-base font-bold text-neutral-900">No media in this category yet</h3>
              <p className="text-xs text-neutral-500 mt-1 max-w-sm">
                Generate fashion models in Stage 1, try-on photoshoots in Stage 2, or runway videos in Stage 5. All outputs will automatically save here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {filteredItems.map(item => {
                const isVideo = item.type === 'video' || item.filename.endsWith('.mp4');
                const mediaSrc = item.videoUrl || item.url || item.image || '';

                return (
                  <div
                    key={item.id}
                    onClick={() => setPreviewItem(item)}
                    className="group relative bg-white border border-neutral-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-lg hover:border-neutral-400 transition-all cursor-pointer flex flex-col"
                  >
                    {/* Media Aspect container */}
                    <div className="aspect-[3/4] bg-neutral-100 relative overflow-hidden">
                      {isVideo ? (
                        <div className="w-full h-full relative flex items-center justify-center bg-neutral-950">
                          <video
                            src={mediaSrc}
                            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                            muted
                            loop
                            playsInline
                            onMouseEnter={e => (e.target as HTMLVideoElement).play().catch(() => {})}
                            onMouseLeave={e => {
                              const v = e.target as HTMLVideoElement;
                              v.pause();
                              v.currentTime = 0;
                            }}
                          />
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none group-hover:opacity-0 transition-opacity">
                            <div className="w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center">
                              <Play size={18} className="ml-0.5 fill-white" />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <img
                          src={mediaSrc}
                          alt={item.prompt || 'Generated Media'}
                          className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                          loading="lazy"
                        />
                      )}

                      {/* Type Badge */}
                      <div className="absolute top-2 left-2 z-10">
                        <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md uppercase tracking-wider shadow-xs ${
                          item.type === 'model'
                            ? 'bg-neutral-900 text-white'
                            : item.type === 'photoshoot'
                            ? 'bg-blue-600 text-white'
                            : item.type === 'video'
                            ? 'bg-purple-600 text-white'
                            : 'bg-neutral-800 text-white'
                        }`}>
                          {item.type}
                        </span>
                      </div>

                      {/* Hover action overlay */}
                      <div className="absolute inset-0 bg-neutral-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                        {onSelectAsModel && item.type !== 'video' && !item.filename.endsWith('.mp4') && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectAsModel(item);
                              onClose();
                            }}
                            className="p-2 rounded-xl bg-white text-neutral-900 hover:bg-neutral-100 transition-colors shadow-md"
                            title="Use as Active Model"
                          >
                            <UserCheck size={16} />
                          </button>
                        )}
                        <button
                          onClick={(e) => handleDownload(item, e)}
                          className="p-2 rounded-xl bg-white text-neutral-900 hover:bg-neutral-100 transition-colors shadow-md"
                          title="Download"
                        >
                          <Download size={16} />
                        </button>
                        <button
                          onClick={(e) => handleDelete(item.id, e)}
                          className={`p-2 rounded-xl transition-colors shadow-md ${
                            confirmDeleteId === item.id
                              ? 'bg-red-600 text-white'
                              : 'bg-white text-neutral-700 hover:text-red-600 hover:bg-red-50'
                          }`}
                          title={confirmDeleteId === item.id ? "Click again to confirm delete" : "Delete from disk"}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Metadata Footer */}
                    <div className="p-2.5 border-t border-neutral-100 bg-white">
                      <p className="text-[11px] font-medium text-neutral-800 line-clamp-1" title={item.prompt}>
                        {item.prompt || item.filename}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-neutral-400 font-mono mt-1">
                        <span>{new Date(item.timestamp).toLocaleDateString()}</span>
                        <span className="truncate max-w-[80px]">{item.filename}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-neutral-200 bg-neutral-50 flex items-center justify-between text-xs text-neutral-500 font-sans">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Local Storage Active • Instant Generation without Cloud API Keys</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-neutral-900 text-white font-medium hover:bg-neutral-800 transition-colors shadow-xs"
          >
            Done
          </button>
        </div>
      </motion.div>

      {/* Fullscreen Preview Modal */}
      <AnimatePresence>
        {previewItem && (
          <div 
            onClick={() => setPreviewItem(null)}
            className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in"
          >
            <div 
              onClick={e => e.stopPropagation()}
              className="max-w-4xl max-h-[92vh] bg-neutral-900 border border-neutral-700 rounded-3xl overflow-hidden flex flex-col shadow-2xl relative"
            >
              <button
                onClick={() => setPreviewItem(null)}
                className="absolute top-4 right-4 z-20 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
              >
                <X size={18} />
              </button>

              <div className="flex-1 overflow-hidden flex items-center justify-center bg-black">
                {previewItem.type === 'video' || previewItem.filename.endsWith('.mp4') ? (
                  <video
                    src={previewItem.videoUrl || previewItem.url}
                    controls
                    autoPlay
                    playsInline
                    loop
                    className="max-h-[75vh] w-auto max-w-full object-contain"
                  />
                ) : (
                  <img
                    src={previewItem.url || previewItem.image}
                    alt={previewItem.prompt}
                    className="max-h-[75vh] w-auto max-w-full object-contain"
                  />
                )}
              </div>

              <div className="p-4 bg-neutral-900 text-white border-t border-neutral-800 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                    {previewItem.type} • {previewItem.filename}
                  </span>
                  <p className="text-xs text-neutral-200 line-clamp-2">
                    {previewItem.prompt || "No prompt details"}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onSelectAsModel && previewItem.type !== 'video' && !previewItem.filename.endsWith('.mp4') && (
                    <button
                      onClick={() => {
                        onSelectAsModel(previewItem);
                        setPreviewItem(null);
                        onClose();
                      }}
                      className="px-3.5 py-2 rounded-xl bg-white text-neutral-900 hover:bg-neutral-100 font-medium text-xs flex items-center gap-1.5 transition-colors"
                    >
                      <UserCheck size={14} /> Use as Model
                    </button>
                  )}
                  <button
                    onClick={(e) => handleDownload(previewItem, e)}
                    className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors border border-neutral-700"
                  >
                    <Download size={14} /> Download
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default StudioMediaGallery;
