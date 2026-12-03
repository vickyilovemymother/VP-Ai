import fs from 'fs';
import path from 'path';
import { spawn, spawnSync, execSync } from 'child_process';
import { BACKEND_BRANDING } from '../api/_lib/branding.js';
import { resolveSafeSubpath, sanitizeOutputFilename } from '../api/_lib/security.js';

const COMFY_URL = process.env.COMFYUI_URL || 'http://127.0.0.1:8188';
const COMFY_INPUT_DIR = 'C:\\Users\\VP_Server\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Shared\\input';
const COMFY_OUTPUT_DIR = 'C:\\Users\\VP_Server\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Shared\\output';

const STUDIO_STORAGE_DIR = path.join(process.cwd(), 'data', 'storage');
const METADATA_FILE = path.join(STUDIO_STORAGE_DIR, 'metadata.json');

export interface MediaItem {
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

function writeMetadataHistory(history: MediaItem[]): void {
  if (!fs.existsSync(STUDIO_STORAGE_DIR)) {
    fs.mkdirSync(STUDIO_STORAGE_DIR, { recursive: true });
  }
  const tmpFile = `${METADATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(history, null, 2), 'utf-8');
  fs.renameSync(tmpFile, METADATA_FILE);
}

export function getStudioHistory(ownerId?: string, isAdmin: boolean = false): MediaItem[] {
  try {
    if (!fs.existsSync(METADATA_FILE)) {
      if (!fs.existsSync(STUDIO_STORAGE_DIR)) {
        fs.mkdirSync(STUDIO_STORAGE_DIR, { recursive: true });
      }
      fs.writeFileSync(METADATA_FILE, JSON.stringify([]), 'utf-8');
      return [];
    }
    const raw = fs.readFileSync(METADATA_FILE, 'utf-8');
    const clean = raw.replace(/^\uFEFF/, '').trim();
    if (!clean) return [];
    const all: MediaItem[] = JSON.parse(clean);
    if (isAdmin) return all;
    if (!ownerId) return [];
    return all.filter((item) => item.metadata?.ownerId === ownerId);
  } catch (err) {
    console.error('[Storage Error] Failed to read metadata.json:', err);
    return [];
  }
}

export function saveStudioMedia(
  type: 'model' | 'photoshoot' | 'video' | 'upload',
  sourceFileOrBuffer: string | Buffer,
  originalFilename: string,
  prompt: string = '',
  metadata: Record<string, any> = {}
): MediaItem {
  const targetSubdir = type === 'model' ? 'models' : type === 'photoshoot' ? 'photoshoots' : type === 'video' ? 'videos' : 'uploads';
  const targetDir = path.join(STUDIO_STORAGE_DIR, targetSubdir);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const rawExt = path.extname(originalFilename).toLowerCase();
  const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.mp4', '.webm'].includes(rawExt)
    ? rawExt
    : (type === 'video' ? '.mp4' : '.png');
  const id = `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const savedFilename = sanitizeOutputFilename(`${type}_${Date.now()}${safeExt}`);
  const targetFilePath = path.join(targetDir, savedFilename);

  if (typeof sourceFileOrBuffer === 'string') {
    if (fs.existsSync(sourceFileOrBuffer)) {
      fs.copyFileSync(sourceFileOrBuffer, targetFilePath);
    } else {
      const cleanBase64 = sourceFileOrBuffer.includes(',') ? sourceFileOrBuffer.split(',')[1] : sourceFileOrBuffer;
      fs.writeFileSync(targetFilePath, Buffer.from(cleanBase64, 'base64'));
    }
  } else {
    fs.writeFileSync(targetFilePath, sourceFileOrBuffer);
  }

  const mediaItem: MediaItem = {
    id,
    type,
    filename: savedFilename,
    url: `/storage/${targetSubdir}/${savedFilename}`,
    prompt,
    timestamp: new Date().toISOString(),
    metadata
  };

  const history = getStudioHistory(undefined, true);
  history.unshift(mediaItem);
  writeMetadataHistory(history);

  return mediaItem;
}

export function deleteStudioMedia(id: string, ownerId?: string, isAdmin: boolean = false): boolean {
  try {
    const history = getStudioHistory(undefined, true);
    const itemIndex = history.findIndex(i => i.id === id);
    if (itemIndex === -1) return false;

    const item = history[itemIndex];
    if (!isAdmin && (!ownerId || item.metadata?.ownerId !== ownerId)) {
      return false;
    }

    const targetSubdir = item.type === 'model' ? 'models' : item.type === 'photoshoot' ? 'photoshoots' : item.type === 'video' ? 'videos' : 'uploads';
    const filePath = resolveSafeSubpath(STUDIO_STORAGE_DIR, `${targetSubdir}/${path.basename(item.filename)}`);

    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    history.splice(itemIndex, 1);
    writeMetadataHistory(history);
    return true;
  } catch (err) {
    console.error('[Storage Error] Failed to delete media item:', err);
    return false;
  }
}

export function clearProjectMedia(projectId?: string, type?: string, ownerId?: string, isAdmin: boolean = false): number {
  try {
    if (!projectId && !isAdmin) {
      return 0;
    }
    const history = getStudioHistory(undefined, true);
    const remaining: MediaItem[] = [];
    let deletedCount = 0;

    for (const item of history) {
      const itemOwnerId = item.metadata?.ownerId;
      const isOwnedByCaller = isAdmin || (Boolean(ownerId) && itemOwnerId === ownerId);
      const itemProjId = item.metadata?.projectId || item.metadata?.project_id || 'default';
      const matchProject = (isAdmin && (!projectId || projectId === 'all')) || itemProjId === projectId;
      const matchType = !type || type === 'all' || item.type === type;

      if (isOwnedByCaller && matchProject && matchType) {
        const targetSubdir = item.type === 'model' ? 'models' : item.type === 'photoshoot' ? 'photoshoots' : item.type === 'video' ? 'videos' : 'uploads';
        const filePath = resolveSafeSubpath(STUDIO_STORAGE_DIR, `${targetSubdir}/${path.basename(item.filename)}`);
        if (filePath && fs.existsSync(filePath)) {
          try { fs.unlinkSync(filePath); } catch {}
        }
        deletedCount++;
      } else {
        remaining.push(item);
      }
    }

    writeMetadataHistory(remaining);
    return deletedCount;
  } catch (err) {
    console.error('[Storage Error] Failed to clear project media:', err);
    return 0;
  }
}


const COMFY_PYTHON = 'C:\\Users\\VP_Server\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Installs\\ComfyUI\\ComfyUI\\.venv\\Scripts\\python.exe';
const COMFY_DIR = 'C:\\Users\\VP_Server\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Installs\\ComfyUI\\ComfyUI';
const COMFY_CONFIG = 'C:\\Users\\VP_Server\\AppData\\Roaming\\Comfy Desktop\\instance-model-paths\\inst-1793303495080.yaml';

let isStartingComfy = false;
let cachedComfyUrl: string | null = null;
let lastUrlCheck = 0;

/**
 * Dynamically discovers the active ComfyUI backend port (port 8188 or 8189)
 */
export async function getComfyUrl(forceFresh = false): Promise<string> {
  const now = Date.now();
  if (!forceFresh && cachedComfyUrl && now - lastUrlCheck < 10000) {
    return cachedComfyUrl;
  }

  const ports = [8188, 8189];
  for (const port of ports) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/system_stats`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) {
        cachedComfyUrl = `http://127.0.0.1:${port}`;
        lastUrlCheck = now;
        return cachedComfyUrl;
      }
    } catch {}
  }

  return process.env.COMFYUI_URL || 'http://127.0.0.1:8188';
}

export async function isComfyRunning(): Promise<boolean> {
  try {
    const url = await getComfyUrl(true);
    const res = await fetch(`${url}/system_stats`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

function isPythonRunning(): boolean {
  try {
    const res = execSync('tasklist /FI "IMAGENAME eq python.exe" /NH', { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] });
    return res.toLowerCase().includes('python.exe');
  } catch {
    return false;
  }
}

export async function ensureComfyUiRunning(): Promise<boolean> {
  if (await isComfyRunning()) {
    return true;
  }
  if (isStartingComfy) {
    return false;
  }
  isStartingComfy = true;

  try {
    // If Python is already initializing in background, wait for it
    if (isPythonRunning()) {
      console.log('[ComfyUI Self-Healing] ComfyUI Python process detected initializing. Waiting for port 8188...');
      for (let i = 0; i < 25; i++) {
        await new Promise(r => setTimeout(r, 1000));
        if (await isComfyRunning()) {
          console.log('[ComfyUI Self-Healing] ComfyUI is now online and ready for fashion generations!');
          isStartingComfy = false;
          return true;
        }
      }
    }

    if (await isComfyRunning()) {
      isStartingComfy = false;
      return true;
    }

    console.log('[ComfyUI Self-Healing] ComfyUI is offline. Automatically booting ComfyUI backend on RTX 3090...');
    if (fs.existsSync(COMFY_PYTHON)) {
      const args = [
        'main.py',
        '--listen', '127.0.0.1',
        '--port', '8188',
        '--extra-model-paths-config', COMFY_CONFIG,
        '--input-directory', COMFY_INPUT_DIR,
        '--output-directory', COMFY_OUTPUT_DIR
      ];

      const child = spawn(COMFY_PYTHON, args, {
        cwd: COMFY_DIR,
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      child.unref();

      console.log(`[ComfyUI Self-Healing] Spawned ComfyUI process (PID: ${child.pid}). Waiting for port 8188...`);
      
      // Poll for readiness up to 25 seconds
      for (let i = 0; i < 25; i++) {
        await new Promise(r => setTimeout(r, 1000));
        if (await isComfyRunning()) {
          console.log('[ComfyUI Self-Healing] ComfyUI is now online and ready for fashion generations!');
          isStartingComfy = false;
          return true;
        }
      }
    } else {
      console.warn('[ComfyUI Self-Healing] Python executable not found at:', COMFY_PYTHON);
    }
  } catch (err: any) {
    console.error('[ComfyUI Self-Healing] Failed to auto-launch ComfyUI:', err.message);
  } finally {
    isStartingComfy = false;
  }
  return false;
}

export interface GpuStats {
  connected: boolean;
  gpuName: string;
  vramTotalGB: number;
  vramFreeGB: number;
  vramUsedGB: number;
  vramPercent: number;
  systemRamTotalGB: number;
  systemRamFreeGB: number;
  comfyVersion: string;
  queueRemaining: number;
  models: string[];
}

export async function getGpuStats(): Promise<GpuStats> {
  try {
    const url = await getComfyUrl();
    const res = await fetch(`${url}/system_stats`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    
    const dev = data.devices?.[0] || {};
    const vramTotal = (dev.vram_total || 25769148416) / (1024 * 1024 * 1024);
    const vramFree = (dev.vram_free || 23739376556) / (1024 * 1024 * 1024);
    const vramUsed = vramTotal - vramFree;
    
    let queueCount = 0;
    try {
      const qRes = await fetch(`${url}/prompt`, { signal: AbortSignal.timeout(2000) });
      const qData = await qRes.json();
      queueCount = qData.exec_info?.queue_remaining || 0;
    } catch {
      // ignore queue check failure
    }

    return {
      connected: true,
      gpuName: dev.name ? dev.name.split(':')[1]?.split(':')[0]?.trim() || "NVIDIA GeForce RTX 3090" : "NVIDIA GeForce RTX 3090",
      vramTotalGB: Math.round(vramTotal * 10) / 10,
      vramFreeGB: Math.round(vramFree * 10) / 10,
      vramUsedGB: Math.round(vramUsed * 10) / 10,
      vramPercent: Math.round((vramUsed / vramTotal) * 100),
      systemRamTotalGB: Math.round(((data.system?.ram_total || 0) / (1024 * 1024 * 1024)) * 10) / 10,
      systemRamFreeGB: Math.round(((data.system?.ram_free || 0) / (1024 * 1024 * 1024)) * 10) / 10,
      comfyVersion: data.system?.comfyui_version || "2.1.0",
      queueRemaining: queueCount,
      models: BACKEND_BRANDING.models
    };
  } catch (err: any) {
    return {
      connected: false,
      gpuName: "NVIDIA GeForce RTX 3090 (Disconnected)",
      vramTotalGB: 24,
      vramFreeGB: 0,
      vramUsedGB: 0,
      vramPercent: 0,
      systemRamTotalGB: 128,
      systemRamFreeGB: 0,
      comfyVersion: "Offline",
      queueRemaining: 0,
      models: []
    };
  }
}

/**
 * Converts any image to pure 24-bit RGB PNG (stripping any alpha channel to prevent Lanczos sinc moiré artifacts)
 */
export function convertToRgbPng(srcPath: string, destPath: string): boolean {
  try {
    const pythonExe = COMFY_PYTHON;
    const pyScript = `import sys; from PIL import Image; im = Image.open(sys.argv[1]); im = im.convert('RGB') if im.mode != 'RGB' else im; im.save(sys.argv[2], format='PNG')`;
    const res = spawnSync(pythonExe, ['-c', pyScript, srcPath, destPath], { encoding: 'utf-8' });
    if (res.error || res.status !== 0) {
      console.warn('[convertToRgbPng] Python convert warning:', res.stderr || res.error?.message);
      if (srcPath !== destPath) {
        fs.copyFileSync(srcPath, destPath);
      }
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[convertToRgbPng] Fallback copy:', err);
    try { if (srcPath !== destPath) fs.copyFileSync(srcPath, destPath); } catch {}
    return false;
  }
}

/**
 * Resolves and saves an input image (storage URL, local file path, data URL, or base64) directly to the ComfyUI Shared Input folder
 */
export function saveInputImage(input: string, prefix = 'vpai_input', forceRgb = false): string {
  try {
    if (!fs.existsSync(COMFY_INPUT_DIR)) {
      fs.mkdirSync(COMFY_INPUT_DIR, { recursive: true });
    }

    if (!input || typeof input !== 'string') {
      throw new Error('Image input data is empty or invalid');
    }

    // 1. If it's a bare safe filename already existing in COMFY_INPUT_DIR
    const safePrefix = sanitizeOutputFilename(prefix, 'vpai_input');
    if (!input.includes('/') && !input.includes('\\') && !input.includes('..') && !input.startsWith('data:')) {
      const safeName = sanitizeOutputFilename(input, '');
      const existingInComfy = safeName ? resolveSafeSubpath(COMFY_INPUT_DIR, safeName, ['.png', '.jpg', '.jpeg', '.webp']) : null;
      if (!forceRgb && existingInComfy && fs.existsSync(existingInComfy) && fs.statSync(existingInComfy).size > 1000) {
        return safeName;
      }
    }

    // 2. If it's a storage path or URL containing /storage/ (strictly validated within STUDIO_STORAGE_DIR)
    if (input.includes('/storage/') || input.startsWith('storage/')) {
      const relPath = input.includes('/storage/') 
        ? input.substring(input.indexOf('/storage/') + '/storage/'.length).split('?')[0]
        : input.replace(/^storage\//, '').split('?')[0];
      const storageFilePath = resolveSafeSubpath(STUDIO_STORAGE_DIR, relPath, ['.png', '.jpg', '.jpeg', '.webp']);
      if (storageFilePath && fs.existsSync(storageFilePath)) {
        const ext = forceRgb ? '.png' : (path.extname(storageFilePath) || '.png');
        const filename = `${safePrefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}${ext}`;
        const targetPath = path.join(COMFY_INPUT_DIR, filename);
        if (forceRgb) {
          convertToRgbPng(storageFilePath, targetPath);
        } else {
          fs.copyFileSync(storageFilePath, targetPath);
        }
        return filename;
      }
      throw new Error('Invalid or missing storage image path');
    }

    // Reject arbitrary filesystem paths (prevents LFI / path traversal)
    if (path.isAbsolute(input)) {
      throw new Error('Arbitrary server file paths are not permitted');
    }

    // 3. Data URL or raw base64 string
    const cleanBase64 = input.includes(',') ? input.split(',')[1] : input;
    if (cleanBase64.length < 100) {
      throw new Error('Invalid image input payload');
    }

    const filename = `${safePrefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.png`;
    const targetPath = path.join(COMFY_INPUT_DIR, filename);
    fs.writeFileSync(targetPath, Buffer.from(cleanBase64, 'base64'));
    if (forceRgb) {
      convertToRgbPng(targetPath, targetPath);
    }
    return filename;
  } catch (err: any) {
    console.error("Error saving input image to ComfyUI:", err);
    throw new Error(`Failed to write image to ComfyUI input: ${err.message}`);
  }
}

/**
 * Submits a prompt graph to ComfyUI
 */
export async function queueComfyPrompt(promptGraph: any): Promise<string> {
  if (!await isComfyRunning()) {
    console.log('[ComfyUI Queue] ComfyUI appears offline, attempting auto-spawn...');
    await ensureComfyUiRunning();
  }
  const url = await getComfyUrl();
  const clientId = `vpai_${Date.now()}`;
  const response = await fetch(`${url}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: promptGraph, client_id: clientId })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`ComfyUI rejected prompt (HTTP ${response.status}): ${errorText}`);
  }

  const result = await response.json();
  if (result.node_errors && Object.keys(result.node_errors).length > 0) {
    throw new Error(`ComfyUI Node Errors: ${JSON.stringify(result.node_errors)}`);
  }

  return result.prompt_id;
}

/**
 * Polls ComfyUI history until the output artifact is ready, prioritizing SeedVR2 upscaled outputs
 */
export async function waitForPromptResult(
  promptId: string, 
  itemType: 'model' | 'photoshoot' | 'video' = 'model',
  promptText: string = '',
  meta: any = {},
  timeoutMs = 300000
): Promise<{ image?: string; videoUrl?: string; url: string; filename: string; id: string; diskPath: string }> {
  const startTime = Date.now();
  const url = await getComfyUrl();

  while (Date.now() - startTime < timeoutMs) {
    try {
      const res = await fetch(`${url}/history/${promptId}`);
      if (res.ok) {
        const historyData = await res.json();
        const runData = historyData[promptId];
        
        if (runData) {
          if (runData.status?.status_str === 'error') {
            const msgs = runData.status?.messages || [];
            const errStr = Array.isArray(msgs) ? msgs.map((m: any) => JSON.stringify(m)).join('; ') : JSON.stringify(runData.status);
            throw new Error(`ComfyUI Node Execution Error: ${errStr}`);
          }
        }
        
        if (runData && runData.outputs) {
          const imageCandidates: { diskPath: string; filename: string; isUpscaled: boolean }[] = [];

          // Look for image and video outputs
          for (const nodeId of Object.keys(runData.outputs)) {
            const nodeOut = runData.outputs[nodeId];
            if (nodeOut.images && nodeOut.images.length > 0) {
              const imgInfo = nodeOut.images[0];
              const subfolder = imgInfo.subfolder || '';
              const filename = imgInfo.filename;
              const diskPath = path.join(COMFY_OUTPUT_DIR, subfolder, filename);

              if (fs.existsSync(diskPath)) {
                if (filename.toLowerCase().endsWith('.mp4') || filename.toLowerCase().endsWith('.webm')) {
                  const mediaItem = saveStudioMedia('video', diskPath, filename, promptText, meta);
                  return {
                    videoUrl: mediaItem.url,
                    url: mediaItem.url,
                    filename: mediaItem.filename,
                    id: mediaItem.id,
                    diskPath
                  };
                }
                const isUpscaled = filename.toLowerCase().includes('upscaled') || 
                                   filename.toLowerCase().includes('seedvr2') || 
                                   subfolder.toLowerCase().includes('seedvr2') ||
                                   nodeId === '525_save';
                imageCandidates.push({ diskPath, filename, isUpscaled });
              }
            }
            // Look for video/gif outputs
            if (nodeOut.gifs && nodeOut.gifs.length > 0) {
              const gifInfo = nodeOut.gifs[0];
              const filename = gifInfo.filename;
              const diskPath = path.join(COMFY_OUTPUT_DIR, gifInfo.subfolder || '', filename);
              const mediaItem = saveStudioMedia('video', diskPath, filename, promptText, meta);
              return {
                videoUrl: mediaItem.url,
                url: mediaItem.url,
                filename: mediaItem.filename,
                id: mediaItem.id,
                diskPath
              };
            }
            if (nodeOut.videos && nodeOut.videos.length > 0) {
              const vidInfo = nodeOut.videos[0];
              const filename = vidInfo.filename;
              const diskPath = path.join(COMFY_OUTPUT_DIR, vidInfo.subfolder || '', filename);
              const mediaItem = saveStudioMedia('video', diskPath, filename, promptText, meta);
              return {
                videoUrl: mediaItem.url,
                url: mediaItem.url,
                filename: mediaItem.filename,
                id: mediaItem.id,
                diskPath
              };
            }
          }

          if (imageCandidates.length > 0) {
            // Prioritize the SeedVR2 upscaled image output if present, or take the latest output
            const chosen = imageCandidates.find(c => c.isUpscaled) || imageCandidates[imageCandidates.length - 1];
            const buffer = fs.readFileSync(chosen.diskPath);
            const mime = chosen.filename.endsWith('.jpg') || chosen.filename.endsWith('.jpeg') ? 'image/jpeg' : 'image/png';
            const base64Image = `data:${mime};base64,${buffer.toString('base64')}`;
            
            // If skipStudioSave is set (e.g. intermediate step in a multi-step pipeline), do not save to studio media history
            if (meta?.skipStudioSave) {
              return {
                image: base64Image,
                url: `/storage/${itemType === 'model' ? 'models' : 'photoshoots'}/${chosen.filename}`,
                filename: chosen.filename,
                id: `temp_${Date.now()}`,
                diskPath: chosen.diskPath
              };
            }

            // Automatically persist into Studio Storage
            const mediaItem = saveStudioMedia(itemType, chosen.diskPath, chosen.filename, promptText, meta);

            return {
              image: base64Image,
              url: mediaItem.url,
              filename: mediaItem.filename,
              id: mediaItem.id,
              diskPath: chosen.diskPath
            };
          }
        }
      }
    } catch (e) {
      // Continue polling
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error(`ComfyUI generation timed out after ${timeoutMs / 1000} seconds`);
}

/**
 * Appends the SeedVR2 7B Int8 Upscaler subgraph matching ComfyUI Upscale_2.0.1 and Virtual_Photoshoot_AI.2.0.1
 * Chaining: Current Output -> Upscale Image (SeedVR2 7B Int8) -> Final Output
 */
export function appendSeedVR2UpscaleNodes(
  graph: Record<string, any>,
  imageOutput: [string, number],
  alphaOutput?: [string, number] | null,
  options: {
    scaleMultiplier?: number;
    prefix?: string;
    seed?: number;
    colorCorrectionMethod?: 'lab' | 'wavelet' | 'adain' | 'none';
    width?: number;
    height?: number;
  } = {}
): string {
  const mult = typeof options.scaleMultiplier === 'number' && options.scaleMultiplier > 0
    ? options.scaleMultiplier
    : 4;
  const scaleMultiplier = Math.min(8, Math.max(1, mult));
  const prefix = options.prefix || 'VPAI_Upscaled';
  const seed = options.seed || Math.floor(Math.random() * 1000000000000000);
  const colorCorrectionMethod = options.colorCorrectionMethod || 'none';

  let resizeInput: [string, number] = imageOutput;
  if (alphaOutput) {
    graph["515"] = {
      inputs: {
        image: imageOutput,
        alpha: alphaOutput
      },
      class_type: "JoinImageWithAlpha",
      _meta: { title: "Join Image with Alpha" }
    };
    resizeInput = ["515", 0];
  }

  // 2. ResizeImageMaskNode (Node 520)
  graph["520"] = {
    inputs: {
      resize_type: "scale by multiplier",
      "resize_type.multiplier": scaleMultiplier,
      scale_method: "lanczos",
      input: resizeInput
    },
    class_type: "ResizeImageMaskNode",
    _meta: { title: "Resize Image (SeedVR2)" }
  };

  // 3. SeedVR2Preprocess (Node 521)
  graph["521"] = {
    inputs: {
      resized_images: ["520", 0]
    },
    class_type: "SeedVR2Preprocess",
    _meta: { title: "SeedVR2 Preprocess" }
  };

  // 4. VAELoader (Node 516)
  graph["516"] = {
    inputs: {
      vae_name: "seedvr2_ema_vae_fp16.safetensors"
    },
    class_type: "VAELoader",
    _meta: { title: "Load SeedVR2 VAE" }
  };

  // 5. UNETLoader (Node 517)
  graph["517"] = {
    inputs: {
      unet_name: "seedvr2_7b_int8_convrot.safetensors",
      weight_dtype: "default"
    },
    class_type: "UNETLoader",
    _meta: { title: "Load SeedVR2 7B UNET" }
  };

  // 6. VAEEncodeTiled (Node 514)
  graph["514"] = {
    inputs: {
      tile_size: 512,
      overlap: 128,
      temporal_size: 4096,
      temporal_overlap: 8,
      pixels: ["521", 0],
      vae: ["516", 0]
    },
    class_type: "VAEEncodeTiled",
    _meta: { title: "VAE Encode Tiled (SeedVR2)" }
  };

  // 7. SeedVR2Conditioning (Node 523)
  graph["523"] = {
    inputs: {
      model: ["517", 0],
      vae_conditioning: ["514", 0]
    },
    class_type: "SeedVR2Conditioning",
    _meta: { title: "SeedVR2 Conditioning" }
  };

  // 8. KSampler (Node 518)
  graph["518"] = {
    inputs: {
      seed: seed,
      steps: 1,
      cfg: 1.0,
      sampler_name: "euler",
      scheduler: "simple",
      denoise: 1.0,
      model: ["517", 0],
      positive: ["523", 0],
      negative: ["523", 1],
      latent_image: ["514", 0]
    },
    class_type: "KSampler",
    _meta: { title: "KSampler (SeedVR2)" }
  };

  // 9. VAEDecodeTiled (Node 519)
  graph["519"] = {
    inputs: {
      tile_size: 512,
      overlap: 128,
      temporal_size: 4096,
      temporal_overlap: 8,
      samples: ["518", 0],
      vae: ["516", 0]
    },
    class_type: "VAEDecodeTiled",
    _meta: { title: "VAE Decode Tiled (SeedVR2)" }
  };

  // 10. SeedVR2PostProcessing (Node 522)
  graph["522"] = {
    inputs: {
      color_correction_method: colorCorrectionMethod,
      images: ["519", 0],
      original_resized_images: ["520", 0]
    },
    class_type: "SeedVR2PostProcessing",
    _meta: { title: "SeedVR2 Post Processing" }
  };

  // 11. Final SaveImage (Node 525_save)
  const saveNodeId = "525_save";
  graph[saveNodeId] = {
    inputs: {
      filename_prefix: prefix,
      images: ["522", 0]
    },
    class_type: "SaveImage",
    _meta: { title: "Save Image (SeedVR2 Upscaled Final)" }
  };

  return saveNodeId;
}

/**
 * Builds the high-fidelity Qwen Image 2.1 Fashion Model Generation workflow
 * Current Output --> Upscale Image (SeedVR2 7B Int8) --> Final Output
 */
export function buildFashionModelWorkflow(params: any): any {
  const seed = Math.floor(Math.random() * 1000000000000000);
  
  const gender = params.gender || 'Female';
  const age = params.age || '25';
  const ethnicity = params.ethnicity || 'Caucasian';
  
  // Format skin tone, honoring Peach / Warm tones
  let skinPrompt = `${params.skinColor || 'Fair'} skin tone, natural skin texture, realistic pores`;
  const rawSkin = (params.skinColor || '').toLowerCase();
  if (rawSkin.includes('peach')) {
    skinPrompt = 'radiant peach undertone skin, luminous porcelain-peach complexion, smooth natural high-fashion skin texture';
  } else if (rawSkin.includes('porcelain')) {
    skinPrompt = 'flawless porcelain skin tone, smooth translucent alabaster complexion, editorial beauty finish';
  } else if (rawSkin.includes('ivory')) {
    skinPrompt = 'warm ivory skin tone, natural skin glow, realistic micro-details';
  } else if (rawSkin.includes('espresso')) {
    skinPrompt = 'rich deep espresso skin tone, radiant deep complexion, stunning high-contrast skin lighting';
  }

  // Gender specific styling
  let genderStyling = '';
  if (gender === 'Male') {
    const facialHair = params.facialHair && params.facialHair !== 'Clean Shaven' 
      ? `with neat groomed ${params.facialHair.toLowerCase()}` 
      : 'clean shaven face';
    genderStyling = `male fashion model, ${params.bodyType || 'Athletic'} physique, ${facialHair}, ${params.faceDetails || 'chiseled jawline, strong brow'}, ${params.hairStyle || 'Fade with textured crop'} hairstyle`;
  } else if (gender === 'Non-binary') {
    genderStyling = `androgynous non-binary fashion model, gender-fluid beauty, ${params.bodyType || 'Androgynous Lean'} silhouette, ${params.faceDetails || 'balanced androgynous symmetry, sculpted neutral cheekbones'}, ${params.hairStyle || 'Textured wolf cut'} hairstyle, high-fashion avant-garde aesthetic`;
  } else {
    // Female
    genderStyling = `female fashion model, ${params.bodyType || 'Slim'} body type, ${params.faceDetails || 'symmetrical sharp jawline, high cheekbones'}, ${params.hairStyle || 'Long wavy'} hair`;
  }

  const camera = params.cameraAngle || 'Full body shot';
  const bg = params.background || 'Studio white background';
  const lighting = params.lighting || 'Studio softbox';
  const mood = params.mood || 'Confident';
  const expression = params.faceExpression || 'Neutral';
  const clothing = params.clothing || 'minimal luxury streetwear';

  let footPrompt = '';
  if (params.footType && params.footType !== 'Not Required') {
    footPrompt += `, feet: ${params.footType.toLowerCase()}`;
  }
  if (params.footwearType && params.footwearType !== 'Not Required') {
    footPrompt += `, footwear: ${params.footwearType.toLowerCase()}`;
  }

  const prompt = `High-end fashion editorial photography. ${genderStyling}, ${age} years old, ${ethnicity} ethnicity, ${skinPrompt}. Expression: ${expression}, mood: ${mood}. Wearing ${clothing}${footPrompt}. Camera framing: ${camera}. Environment: ${bg}. Lighting: ${lighting} lighting. 8k resolution, photorealistic, Vogue editorial styling, sharp focus, beautiful fabric drape, masterclass fashion photography. ${params.customPrompt || ''}`;

  // Target width & height for custom size
  const targetW = params?.width && params.width > 0 ? Math.max(256, Math.min(1536, Math.round(params.width / 32) * 32)) : 896;
  const targetH = params?.height && params.height > 0 ? Math.max(256, Math.min(1536, Math.round(params.height / 32) * 32)) : 1152;
  const finalW = params?.customSize ? targetW : 896;
  const finalH = params?.customSize ? targetH : 1152;

  const graph: any = {
    "1": {
      "inputs": {
        "unet_name": "qwen_image_2.1_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "class_type": "UNETLoader"
    },
    "2": {
      "inputs": {
        "clip_name": "qwen3vl_8b_int8_convrot.safetensors",
        "type": "qwen_image",
        "device": "default"
      },
      "class_type": "CLIPLoader"
    },
    "3": {
      "inputs": {
        "vae_name": "qwen_image_2.1_vae_bf16.safetensors"
      },
      "class_type": "VAELoader"
    },
    "4": {
      "inputs": {
        "width": finalW,
        "height": finalH,
        "batch_size": 1
      },
      "class_type": "EmptyLatentImage",
      "_meta": { "title": "Empty Latent Image (Custom Size)" }
    },
    "5": {
      "inputs": {
        "text": prompt,
        "clip": ["2", 0]
      },
      "class_type": "CLIPTextEncode"
    },
    "6": {
      "inputs": {
        "text": "deformed, distorted, ugly, blurry, bad anatomy, bad hands, low quality, watermark, signature",
        "clip": ["2", 0]
      },
      "class_type": "CLIPTextEncode"
    },
    "7": {
      "inputs": {
        "seed": seed,
        "steps": 25,
        "cfg": 2.5,
        "sampler_name": "euler",
        "scheduler": "simple",
        "denoise": 1.0,
        "model": ["1", 0],
        "positive": ["5", 0],
        "negative": ["6", 0],
        "latent_image": ["4", 0]
      },
      "class_type": "KSampler"
    },
    "8": {
      "inputs": {
        "samples": ["7", 0],
        "vae": ["3", 0]
      },
      "class_type": "VAEDecode"
    }
  };

  // Model Generator: Automatically upscale all generated model images by default using SeedVR2 7B Int8 (Upscale_2.0.1)
  // Default Scale Multiplier = 4
  const isUpscaleOn = params?.enableUpscale !== false;
  const mult = Math.min(8, Math.max(1, Number(params?.scaleMultiplier) || 4));

  if (isUpscaleOn) {
    graph["9"] = {
      "inputs": {
        "images": ["8", 0]
      },
      "class_type": "PreviewImage"
    };

    // Chaining: Current Output --> Upscale Image (SeedVR2 7B Int8) --> Final Output
    appendSeedVR2UpscaleNodes(graph, ["8", 0], null, {
      scaleMultiplier: mult,
      prefix: "VPAI_Model_Upscaled",
      seed: seed,
      colorCorrectionMethod: "none",
      width: finalW,
      height: finalH
    });
  } else {
    // Upscale OFF: Direct output without SeedVR2 upscaler pass
    graph["9"] = {
      "inputs": {
        "filename_prefix": "VPAI_Model_Direct",
        "images": ["8", 0]
      },
      "class_type": "SaveImage"
    };
  }

  return graph;
}

/**
 * Dedicated Stage 1 Model Generator Workflow:
 * Generates unscaled native high-fashion human model image via Qwen 2.1
 */
export function buildFashionModelDirectWorkflow(params: any): Record<string, any> {
  const seed = Math.floor(Math.random() * 1000000000000000);
  
  const gender = params.gender || 'Female';
  const age = params.age || '25';
  const ethnicity = params.ethnicity || 'Caucasian';
  
  // Format skin tone, honoring Peach / Warm tones
  let skinPrompt = `${params.skinColor || 'Fair'} skin tone, natural skin texture, realistic pores`;
  const rawSkin = (params.skinColor || '').toLowerCase();
  if (rawSkin.includes('peach')) {
    skinPrompt = 'radiant peach undertone skin, luminous porcelain-peach complexion, smooth natural high-fashion skin texture';
  } else if (rawSkin.includes('porcelain')) {
    skinPrompt = 'flawless porcelain skin tone, smooth translucent alabaster complexion, editorial beauty finish';
  } else if (rawSkin.includes('ivory')) {
    skinPrompt = 'warm ivory skin tone, natural skin glow, realistic micro-details';
  } else if (rawSkin.includes('espresso')) {
    skinPrompt = 'rich deep espresso skin tone, radiant deep complexion, stunning high-contrast skin lighting';
  }

  // Gender specific styling
  let genderStyling = '';
  if (gender === 'Male') {
    const facialHair = params.facialHair && params.facialHair !== 'Clean Shaven' 
      ? `with neat groomed ${params.facialHair.toLowerCase()}` 
      : 'clean shaven face';
    genderStyling = `male fashion model, ${params.bodyType || 'Athletic'} physique, ${facialHair}, ${params.faceDetails || 'chiseled jawline, strong brow'}, ${params.hairStyle || 'Fade with textured crop'} hairstyle`;
  } else if (gender === 'Non-binary') {
    genderStyling = `androgynous non-binary fashion model, gender-fluid beauty, ${params.bodyType || 'Androgynous Lean'} silhouette, ${params.faceDetails || 'balanced androgynous symmetry, sculpted neutral cheekbones'}, ${params.hairStyle || 'Textured wolf cut'} hairstyle, high-fashion avant-garde aesthetic`;
  } else {
    // Female
    genderStyling = `female fashion model, ${params.bodyType || 'Slim'} body type, ${params.faceDetails || 'symmetrical sharp jawline, high cheekbones'}, ${params.hairStyle || 'Long wavy'} hair`;
  }

  const camera = params.cameraAngle || 'Full body shot';
  const bg = params.background || 'Studio white background';
  const lighting = params.lighting || 'Studio softbox';
  const mood = params.mood || 'Confident';
  const expression = params.faceExpression || 'Neutral';
  const clothing = params.clothing || 'minimal luxury streetwear';

  let footPrompt = '';
  if (params.footType && params.footType !== 'Not Required') {
    footPrompt += `, feet: ${params.footType.toLowerCase()}`;
  }
  if (params.footwearType && params.footwearType !== 'Not Required') {
    footPrompt += `, footwear: ${params.footwearType.toLowerCase()}`;
  }

  const prompt = `High-end fashion editorial photography. ${genderStyling}, ${age} years old, ${ethnicity} ethnicity, ${skinPrompt}. Expression: ${expression}, mood: ${mood}. Wearing ${clothing}${footPrompt}. Camera framing: ${camera}. Environment: ${bg}. Lighting: ${lighting} lighting. 8k resolution, photorealistic, Vogue editorial styling, sharp focus, beautiful fabric drape, masterclass fashion photography. ${params.customPrompt || ''}`;

  // Target width & height for custom size
  const targetW = params?.width && params.width > 0 ? Math.max(256, Math.min(1536, Math.round(params.width / 32) * 32)) : 896;
  const targetH = params?.height && params.height > 0 ? Math.max(256, Math.min(1536, Math.round(params.height / 32) * 32)) : 1152;
  const finalW = params?.customSize ? targetW : 896;
  const finalH = params?.customSize ? targetH : 1152;

  return {
    "1": {
      "inputs": {
        "unet_name": "qwen_image_2.1_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "class_type": "UNETLoader"
    },
    "2": {
      "inputs": {
        "clip_name": "qwen3vl_8b_int8_convrot.safetensors",
        "type": "qwen_image",
        "device": "default"
      },
      "class_type": "CLIPLoader"
    },
    "3": {
      "inputs": {
        "vae_name": "qwen_image_2.1_vae_bf16.safetensors"
      },
      "class_type": "VAELoader"
    },
    "4": {
      "inputs": {
        "width": finalW,
        "height": finalH,
        "batch_size": 1
      },
      "class_type": "EmptyLatentImage",
      "_meta": { "title": "Empty Latent Image (Custom Size)" }
    },
    "5": {
      "inputs": {
        "text": prompt,
        "clip": ["2", 0]
      },
      "class_type": "CLIPTextEncode"
    },
    "6": {
      "inputs": {
        "text": "deformed, distorted, ugly, blurry, bad anatomy, bad hands, low quality, watermark, signature",
        "clip": ["2", 0]
      },
      "class_type": "CLIPTextEncode"
    },
    "7": {
      "inputs": {
        "seed": seed,
        "steps": 25,
        "cfg": 2.5,
        "sampler_name": "euler",
        "scheduler": "simple",
        "denoise": 1.0,
        "model": ["1", 0],
        "positive": ["5", 0],
        "negative": ["6", 0],
        "latent_image": ["4", 0]
      },
      "class_type": "KSampler"
    },
    "8": {
      "inputs": {
        "samples": ["7", 0],
        "vae": ["3", 0]
      },
      "class_type": "VAEDecode"
    },
    "9": {
      "inputs": {
        "filename_prefix": "VPAI_Model_Direct",
        "images": ["8", 0]
      },
      "class_type": "SaveImage"
    }
  };
}

/**
 * Dedicated Upscale_2.0.1 Workflow:
 * Loads any input image and upscales it via SeedVR2 7B Int8
 * Exactly matches the manual ComfyUI Upscale_2.0.1 execution
 */
export function buildUpscale201Workflow(
  imageFilename: string,
  options: {
    scaleMultiplier?: number;
    prefix?: string;
    seed?: number;
    colorCorrectionMethod?: 'none' | 'lab' | 'wavelet' | 'adain';
  } = {}
): Record<string, any> {
  const mult = Math.min(8, Math.max(1, Number(options.scaleMultiplier) || 4));
  const prefix = options.prefix || 'VPAI_Model_Upscaled';
  const seed = options.seed || Math.floor(Math.random() * 1000000000000000);
  const colorCorrectionMethod = options.colorCorrectionMethod || 'none';

  return {
    "1": {
      "inputs": {
        "image": imageFilename
      },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image for Upscale_2.0.1" }
    },
    "57": {
      "inputs": {
        "resize_type": "scale by multiplier",
        "resize_type.multiplier": mult,
        "scale_method": "lanczos",
        "input": ["1", 0]
      },
      "class_type": "ResizeImageMaskNode",
      "_meta": { "title": "Resize Image/Mask" }
    },
    "58": {
      "inputs": {
        "resized_images": ["57", 0]
      },
      "class_type": "SeedVR2Preprocess",
      "_meta": { "title": "Pre-Process SeedVR2 Input" }
    },
    "51": {
      "inputs": {
        "vae_name": "seedvr2_ema_vae_fp16.safetensors"
      },
      "class_type": "VAELoader",
      "_meta": { "title": "Load SeedVR2 VAE" }
    },
    "52": {
      "inputs": {
        "unet_name": "seedvr2_7b_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "class_type": "UNETLoader",
      "_meta": { "title": "Load Diffusion Model" }
    },
    "48": {
      "inputs": {
        "tile_size": 512,
        "overlap": 128,
        "temporal_size": 4096,
        "temporal_overlap": 8,
        "pixels": ["58", 0],
        "vae": ["51", 0]
      },
      "class_type": "VAEEncodeTiled",
      "_meta": { "title": "VAE Encode (Tiled)" }
    },
    "61": {
      "inputs": {
        "model": ["52", 0],
        "vae_conditioning": ["48", 0]
      },
      "class_type": "SeedVR2Conditioning",
      "_meta": { "title": "Apply SeedVR2 Conditioning" }
    },
    "54": {
      "inputs": {
        "seed": seed,
        "steps": 1,
        "cfg": 1.0,
        "sampler_name": "euler",
        "scheduler": "simple",
        "denoise": 1.0,
        "model": ["52", 0],
        "positive": ["61", 0],
        "negative": ["61", 1],
        "latent_image": ["48", 0]
      },
      "class_type": "KSampler",
      "_meta": { "title": "KSampler (SeedVR2)" }
    },
    "55": {
      "inputs": {
        "tile_size": 512,
        "overlap": 128,
        "temporal_size": 4096,
        "temporal_overlap": 8,
        "samples": ["54", 0],
        "vae": ["51", 0]
      },
      "class_type": "VAEDecodeTiled",
      "_meta": { "title": "VAE Decode (Tiled)" }
    },
    "59": {
      "inputs": {
        "color_correction_method": colorCorrectionMethod,
        "images": ["55", 0],
        "original_resized_images": ["57", 0]
      },
      "class_type": "SeedVR2PostProcessing",
      "_meta": { "title": "Post-Process SeedVR2 Output" }
    },
    "9": {
      "inputs": {
        "filename_prefix": prefix,
        "images": ["59", 0]
      },
      "class_type": "SaveImage",
      "_meta": { "title": "Save Upscaled Image" }
    }
  };
}

/**
 * Extracts comprehensive model appearance characteristics from model metadata
 */
export function extractModelStyling(modelDetails: any, fallbackGender: string = 'Female'): {
  gender: string;
  genderStyling: string;
  skinPrompt: string;
  age: string;
  ethnicity: string;
  clothing: string;
  footwear: string;
} {
  let meta = modelDetails || {};
  if (typeof modelDetails?.metadata === 'string') {
    try {
      meta = { ...JSON.parse(modelDetails.metadata), ...modelDetails };
    } catch {
      // ignore parse fallback
    }
  }

  const gender = meta.gender || fallbackGender || 'Female';
  const age = meta.age || '25';
  const ethnicity = meta.ethnicity || 'Caucasian';

  let skinPrompt = `${meta.skinColor || 'Fair'} skin tone, natural skin texture, realistic pores`;
  const rawSkin = (meta.skinColor || '').toLowerCase();
  if (rawSkin.includes('peach')) {
    skinPrompt = 'radiant peach undertone skin, luminous porcelain-peach complexion, smooth natural high-fashion skin texture';
  } else if (rawSkin.includes('porcelain')) {
    skinPrompt = 'flawless porcelain skin tone, smooth translucent alabaster complexion, editorial beauty finish';
  } else if (rawSkin.includes('ivory')) {
    skinPrompt = 'warm ivory skin tone, natural skin glow, realistic micro-details';
  } else if (rawSkin.includes('espresso')) {
    skinPrompt = 'rich deep espresso skin tone, radiant deep complexion, stunning high-contrast skin lighting';
  }

  let genderStyling = '';
  if (gender === 'Male') {
    const facialHair = meta.facialHair && meta.facialHair !== 'Clean Shaven' 
      ? `with neat groomed ${meta.facialHair.toLowerCase()}` 
      : 'clean shaven face';
    genderStyling = `male fashion model, ${meta.bodyType || 'Athletic'} physique, ${facialHair}, ${meta.faceDetails || 'chiseled jawline, strong brow'}, ${meta.hairStyle || 'Fade with textured crop'} hairstyle`;
  } else if (gender === 'Non-binary') {
    genderStyling = `androgynous non-binary fashion model, gender-fluid beauty, ${meta.bodyType || 'Androgynous Lean'} silhouette, ${meta.faceDetails || 'balanced androgynous symmetry, sculpted neutral cheekbones'}, ${meta.hairStyle || 'Textured wolf cut'} hairstyle, high-fashion avant-garde aesthetic`;
  } else {
    genderStyling = `female fashion model, ${meta.bodyType || 'Slim'} body type, ${meta.faceDetails || 'symmetrical sharp jawline, high cheekbones'}, ${meta.hairStyle || 'Long wavy'} hair`;
  }

  const clothing = meta.clothing || 'minimal luxury high-fashion editorial styling';
  let footwear = '';
  if (meta.footwearType && meta.footwearType !== 'Not Required') {
    footwear = `, wearing ${meta.footwearType.toLowerCase()}`;
  } else if (meta.footType && meta.footType !== 'Not Required') {
    footwear = `, feet: ${meta.footType.toLowerCase()}`;
  }

  return { gender, genderStyling, skinPrompt, age, ethnicity, clothing, footwear };
}

/**
 * Builds the high-fidelity Pose Generation workflow matching Model Generator quality
 */
export function buildPoseWorkflow(
  modelFilename: string,
  poseType: string,
  background: string,
  gender: string = 'Female',
  category: string = 'Full Body',
  modelDetails?: any,
  customPrompt?: string,
  scaleMultiplier?: number,
  enableUpscale: boolean = false
): any {
  const seed = Math.floor(Math.random() * 1000000000000000);
  const styling = extractModelStyling(modelDetails, gender);
  
  const framing = category || 'Full body shot';
  
  let bgDirective = '';
  if (background && background !== 'Keep the Same Background') {
    bgDirective = `Completely replace the background environment. The model is standing in a brand new environment: ${background}. Replace all background elements and lighting to seamlessly match this new ${background} environment.`;
  } else {
    bgDirective = `Preserve and keep the identical background environment, setting, and studio backdrop from <image1>.`;
  }

  let prompt = `High-fashion editorial photoshoot of the model in <image1>. Preserving identical facial likeness, facial features, hair, skin tone, and body proportions from <image1>. The model performs the pose action: "${poseType}". Camera framing: ${framing}. Background environment: ${bgDirective}. 8k resolution, photorealistic, Vogue Italia runway catalog aesthetic, sharp focus, masterclass fashion photography, immaculate anatomy and natural hand posture.`;

  if (customPrompt && customPrompt.trim()) {
    prompt += ` Additional styling details and pose direction: ${customPrompt.trim()}.`;
  }

  const graph: any = {
    "451": {
      "inputs": {
        "unet_name": "qwen_image_2.1_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "class_type": "UNETLoader",
      "_meta": { "title": "Load Diffusion Model" }
    },
    "453": {
      "inputs": {
        "clip_name": "qwen3vl_8b_int8_convrot.safetensors",
        "type": "qwen_image",
        "device": "default"
      },
      "class_type": "CLIPLoader",
      "_meta": { "title": "Load CLIP" }
    },
    "454": {
      "inputs": {
        "vae_name": "qwen_image_2.1_vae_bf16.safetensors"
      },
      "class_type": "VAELoader",
      "_meta": { "title": "Load VAE" }
    },
    "469": {
      "inputs": {
        "device": "auto",
        "dtype": "default",
        "model": ["451", 0]
      },
      "class_type": "QwenImage21Cache",
      "_meta": { "title": "Qwen Image 2.1 Cache" }
    },
    "470": {
      "inputs": {
        "image": modelFilename
      },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image (Model)" }
    },
    "474": {
      "inputs": {
        "clip": ["453", 0],
        "vae": ["454", 0],
        "prompt": prompt,
        "negative_prompt": "",
        "resolution": 1024,
        "images.image_1": ["470", 0]
      },
      "class_type": "TextEncodeQwenImage21",
      "_meta": { "title": "Text Encode Qwen Image 2.1" }
    },
    "458": {
      "inputs": {
        "seed": seed,
        "steps": 25,
        "cfg": 1.0,
        "sampler_name": "euler",
        "scheduler": "simple",
        "denoise": 1.0,
        "model": ["469", 0],
        "positive": ["474", 0],
        "negative": ["474", 1],
        "latent_image": ["474", 2]
      },
      "class_type": "KSampler",
      "_meta": { "title": "KSampler" }
    },
    "457": {
      "inputs": {
        "samples": ["458", 0],
        "vae": ["454", 0]
      },
      "class_type": "VAEDecode",
      "_meta": { "title": "VAE Decode" }
    }
  };

  const isUpscaleOn = enableUpscale !== false;
  const mult = Math.min(8, Math.max(1, Number(scaleMultiplier) || (modelDetails && (modelDetails.scaleMultiplier || modelDetails.upscaleMultiplier)) || 4));

  if (isUpscaleOn) {
    graph["461"] = {
      "inputs": {
        "images": ["457", 0]
      },
      "class_type": "PreviewImage",
      "_meta": { "title": "Preview Image (Qwen Raw)" }
    };

    // Chaining: Current Output --> Upscale Image (SeedVR2 7B Int8) --> Final Output
    appendSeedVR2UpscaleNodes(graph, ["457", 0], ["470", 1], {
      scaleMultiplier: mult,
      prefix: "VPAI_Pose_Upscaled",
      seed: seed,
      colorCorrectionMethod: "none"
    });
  } else {
    // Upscale OFF: Direct output without SeedVR2 upscaler pass
    graph["461"] = {
      "inputs": {
        "filename_prefix": "VPAI_Pose_Direct",
        "images": ["457", 0]
      },
      "class_type": "SaveImage",
      "_meta": { "title": "Save Image (Pose Direct)" }
    };
  }

  return graph;
}

/**
 * Builds the exact "Virtual_Photoshoot_AI" workflow from ComfyUI
 */
export function buildPhotoshootWorkflow(
  modelFilename: string, 
  garmentFilename?: string | null, 
  promptText?: string,
  bottomFilename?: string | null,
  modelDetails?: any,
  jacketFilename?: string | null,
  shoesFilename?: string | null,
  accessoriesFilename?: string | null,
  negativePrompt?: string,
  width?: number,
  height?: number,
  bagFilename?: string | null,
  customSize?: boolean,
  scaleMultiplier?: number,
  enableUpscale: boolean = false
): any {
  const seed = Math.floor(Math.random() * 1000000000000000);

  const graph: any = {
    // 1. Diffusion Model Loader
    "451": {
      "inputs": {
        "unet_name": "qwen_image_2.1_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "class_type": "UNETLoader",
      "_meta": { "title": "Load Diffusion Model" }
    },
    // 2. Multimodal CLIP Loader
    "453": {
      "inputs": {
        "clip_name": "qwen3vl_8b_int8_convrot.safetensors",
        "type": "qwen_image",
        "device": "default"
      },
      "class_type": "CLIPLoader",
      "_meta": { "title": "Load CLIP" }
    },
    // 3. VAE Loader
    "454": {
      "inputs": {
        "vae_name": "qwen_image_2.1_vae_bf16.safetensors"
      },
      "class_type": "VAELoader",
      "_meta": { "title": "Load VAE" }
    },
    // 4. Qwen Image 2.1 KV Cache
    "469": {
      "inputs": {
        "device": "auto",
        "dtype": "default",
        "model": ["451", 0]
      },
      "class_type": "QwenImage21Cache",
      "_meta": { "title": "Qwen Image 2.1 Cache" }
    },
    // 5. Model Image (image_1 / <image1>)
    "470": {
      "inputs": {
        "image": modelFilename
      },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image (Model)" }
    }
  };

  const textEncodeInputs: any = {
    "clip": ["453", 0],
    "vae": ["454", 0],
    "resolution": 0,
    "negative_prompt": negativePrompt && negativePrompt.trim()
      ? `${negativePrompt.trim()}, altered garment shape, distorted clothing structure, color shifts, changed patterns, missing garment details, altered logos, mismatched fabric textures, loose irregular fit, deformed collar, deformed sleeves, deformed seams, blurry, low resolution, bad anatomy, deformed hands, unnatural limb positions`
      : "altered garment shape, distorted clothing structure, color shifts, changed patterns, missing garment details, altered logos, mismatched fabric textures, loose irregular fit, deformed collar, deformed sleeves, deformed seams, blurry, low resolution, bad anatomy, deformed hands, unnatural limb positions",
    "images.image_1": ["470", 0]
  };

  let imageIndex = 2;
  const imageTags: string[] = [];

  // Top or primary garment (<image2>)
  if (garmentFilename) {
    const nodeKey = "475";
    graph[nodeKey] = {
      "inputs": { "image": garmentFilename },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image (Top / Garment)" }
    };
    textEncodeInputs[`images.image_${imageIndex}`] = [nodeKey, 0];
    imageTags.push(`top garment in <image${imageIndex}>`);
    imageIndex++;
  }

  // Bottom wear (<image3>)
  if (bottomFilename) {
    const nodeKey = "502";
    graph[nodeKey] = {
      "inputs": { "image": bottomFilename },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image (Bottom)" }
    };
    textEncodeInputs[`images.image_${imageIndex}`] = [nodeKey, 0];
    imageTags.push(`bottom wear in <image${imageIndex}>`);
    imageIndex++;
  }

  // Jacket / Outerwear (<image4>)
  if (jacketFilename) {
    const nodeKey = "503";
    graph[nodeKey] = {
      "inputs": { "image": jacketFilename },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image (Jacket)" }
    };
    textEncodeInputs[`images.image_${imageIndex}`] = [nodeKey, 0];
    imageTags.push(`jacket in <image${imageIndex}>`);
    imageIndex++;
  }

  // Shoes / Footwear (<image5>)
  if (shoesFilename) {
    const nodeKey = "505";
    graph[nodeKey] = {
      "inputs": { "image": shoesFilename },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image (Shoes)" }
    };
    textEncodeInputs[`images.image_${imageIndex}`] = [nodeKey, 0];
    imageTags.push(`shoes in <image${imageIndex}>`);
    imageIndex++;
  }

  // Cap / Headwear / Accessories (<image6>)
  if (accessoriesFilename) {
    const nodeKey = "506";
    graph[nodeKey] = {
      "inputs": { "image": accessoriesFilename },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image (Cap / Accessories)" }
    };
    textEncodeInputs[`images.image_${imageIndex}`] = [nodeKey, 0];
    imageTags.push(`cap and accessories in <image${imageIndex}>`);
    imageIndex++;
  }

  // Independent Bag / Handbag / Backpack (<image7>)
  if (bagFilename) {
    const nodeKey = "507";
    graph[nodeKey] = {
      "inputs": { "image": bagFilename },
      "class_type": "LoadImage",
      "_meta": { "title": "Load Image (Bag)" }
    };
    textEncodeInputs[`images.image_${imageIndex}`] = [nodeKey, 0];
    imageTags.push(`bag in <image${imageIndex}>`);
    imageIndex++;
  }

  // Instruction prompt matching Virtual_Photoshoot_AI template with strict garment preservation
  let instruction = '';
  if (imageTags.length > 0) {
    instruction = `CRITICAL DIRECTIVE: 100% exact garment preservation. The character in <image1> is wearing and carrying ${imageTags.join(', ')}. Faithfully preserve the exact original shape, structural silhouette, fit, cut, neckline, seamlines, fabric texture, prints, logos, embroidery, and exact true colors of every uploaded garment without alteration, warping, or color shifting. Flawless fit on the character with realistic fabric drape, folds, creases, and natural physical interaction.`;
  } else {
    instruction = `High-end fashion editorial photoshoot of the model in <image1>. Preserving identical facial likeness, hair, skin tone, and body proportions.`;
  }

  if (promptText && promptText.trim()) {
    instruction += ` Scene, environment, and styling: ${promptText.trim()}.`;
  } else {
    instruction += ` High-end fashion editorial photoshoot, studio lighting, photorealistic, sharp focus, masterclass commercial fashion photography.`;
  }

  textEncodeInputs["prompt"] = instruction;

  // TextEncodeQwenImage21 node
  graph["474"] = {
    "inputs": textEncodeInputs,
    "class_type": "TextEncodeQwenImage21",
    "_meta": { "title": "Text Encode Qwen Image 2.1" }
  };

  // Target width & height for custom size (diffusion budget capped at 1536 to prevent DiT quadratic memory explosion)
  const targetW = width && width > 0 ? Math.max(256, Math.min(1536, Math.round(width / 32) * 32)) : 896;
  const targetH = height && height > 0 ? Math.max(256, Math.min(1536, Math.round(height / 32) * 32)) : 1152;

  // Node 456: EmptyLatentImage (Used when custom_size is ON)
  graph["456"] = {
    "inputs": {
      "width": targetW,
      "height": targetH,
      "batch_size": 1
    },
    "class_type": "EmptyLatentImage",
    "_meta": { "title": "Empty Latent Image (Custom Size)" }
  };

  // Node 468: ComfySwitchNode (If/Else Switch: custom_size ON/OFF)
  // on_false: ["474", 2] -> native canvas encoded from image_1 (model)
  // on_true: ["456", 0] -> empty latent with custom width and height
  graph["468"] = {
    "inputs": {
      "switch": !!customSize,
      "on_false": ["474", 2],
      "on_true": ["456", 0]
    },
    "class_type": "ComfySwitchNode",
    "_meta": { "title": "If/Else Switch (Custom Size)" }
  };

  // KSampler with exact official Qwen parameters (cfg: 1.0, euler, simple, denoise: 1.0)
  graph["458"] = {
    "inputs": {
      "seed": seed,
      "steps": 25,
      "cfg": 1.0,
      "sampler_name": "euler",
      "scheduler": "simple",
      "denoise": 1.0,
      "model": ["469", 0],
      "positive": ["474", 0],
      "negative": ["474", 1],
      "latent_image": ["468", 0]
    },
    "class_type": "KSampler",
    "_meta": { "title": "KSampler" }
  };

  // VAEDecode
  graph["457"] = {
    "inputs": {
      "samples": ["458", 0],
      "vae": ["454", 0]
    },
    "class_type": "VAEDecode",
    "_meta": { "title": "VAE Decode" }
  };

  const isUpscaleOn = enableUpscale !== false;
  const mult = Math.min(8, Math.max(1, Number(scaleMultiplier) || (modelDetails && (modelDetails.scaleMultiplier || modelDetails.upscaleMultiplier)) || 4));

  if (isUpscaleOn) {
    // Node 526: PreviewImage (Intermediate Qwen Output)
    graph["526"] = {
      "inputs": {
        "images": ["457", 0]
      },
      "class_type": "PreviewImage",
      "_meta": { "title": "Preview Image (Qwen Raw)" }
    };

    // Chaining: Current Output --> Upscale Image (SeedVR2 7B Int8) --> Final Output
    appendSeedVR2UpscaleNodes(graph, ["457", 0], ["470", 1], {
      scaleMultiplier: mult,
      prefix: "VPAI_Photoshoot_Upscaled",
      seed: seed,
      colorCorrectionMethod: "none"
    });
  } else {
    // Upscale OFF: Direct output without SeedVR2 upscaler pass
    graph["526"] = {
      "inputs": {
        "filename_prefix": "VPAI_Photoshoot_Direct",
        "images": ["457", 0]
      },
      "class_type": "SaveImage",
      "_meta": { "title": "Save Image (Photoshoot Direct)" }
    };
  }

  return graph;
}

/**
 * Builds the ultra-fast Wan 2.2 14B Lightning 4-Step Video Generation workflow
 */
export function buildWanVideoWorkflow(
  imageFilename: string,
  promptText: string = '',
  width: number = 480,
  height: number = 720,
  durationSeconds: number = 3
): any {
  const seed = Math.floor(Math.random() * 1000000000000000);
  const frameCount = Math.max(17, Math.min(81, Math.round(durationSeconds * 16) + 1));
  const roundedWidth = Math.max(384, Math.min(1024, Math.round(width / 16) * 16));
  const roundedHeight = Math.max(512, Math.min(1280, Math.round(height / 16) * 16));

  const positivePrompt = promptText && promptText.trim()
    ? promptText.trim()
    : 'Fashion runway model walking with elegance, high fashion clothing motion, cinematic lighting, 4k';

  const negativePrompt = '色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，JPEG压缩残留，丑陋的，残缺的，多余的手指，画得不好的手部，画得不好的脸部，畸形的，毁容的，形态畸形的肢体，手指融合，静止不动的画面，杂乱的背景，三条腿，背景人很多，倒着走, deformed, low quality, jitter, stutter';

  return {
    "1": {
      "inputs": { "image": imageFilename },
      "class_type": "LoadImage"
    },
    "2": {
      "inputs": {
        "clip_name": "umt5_xxl_fp8_e4m3fn_scaled.safetensors",
        "type": "wan",
        "device": "default"
      },
      "class_type": "CLIPLoader"
    },
    "3": {
      "inputs": {
        "vae_name": "wan_2.1_vae.safetensors"
      },
      "class_type": "VAELoader"
    },
    "4": {
      "inputs": {
        "text": positivePrompt,
        "clip": ["2", 0]
      },
      "class_type": "CLIPTextEncode"
    },
    "5": {
      "inputs": {
        "text": negativePrompt,
        "clip": ["2", 0]
      },
      "class_type": "CLIPTextEncode"
    },
    "6": {
      "inputs": {
        "width": roundedWidth,
        "height": roundedHeight,
        "length": frameCount,
        "batch_size": 1,
        "positive": ["4", 0],
        "negative": ["5", 0],
        "vae": ["3", 0],
        "start_image": ["1", 0]
      },
      "class_type": "WanImageToVideo"
    },
    // High Noise 14B + 4step LoRA
    "7": {
      "inputs": {
        "unet_name": "wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors",
        "weight_dtype": "default"
      },
      "class_type": "UNETLoader"
    },
    "8": {
      "inputs": {
        "lora_name": "wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors",
        "strength_model": 1.0,
        "model": ["7", 0]
      },
      "class_type": "LoraLoaderModelOnly"
    },
    "9": {
      "inputs": {
        "shift": 5.0,
        "model": ["8", 0]
      },
      "class_type": "ModelSamplingSD3"
    },
    // Low Noise 14B + 4step LoRA
    "10": {
      "inputs": {
        "unet_name": "wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors",
        "weight_dtype": "default"
      },
      "class_type": "UNETLoader"
    },
    "11": {
      "inputs": {
        "lora_name": "wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors",
        "strength_model": 1.0,
        "model": ["10", 0]
      },
      "class_type": "LoraLoaderModelOnly"
    },
    "12": {
      "inputs": {
        "shift": 5.0,
        "model": ["11", 0]
      },
      "class_type": "ModelSamplingSD3"
    },
    // Stage 1: High Noise KSampler (steps 0 to 2)
    "13": {
      "inputs": {
        "add_noise": "enable",
        "noise_seed": seed,
        "steps": 4,
        "cfg": 1.0,
        "sampler_name": "euler",
        "scheduler": "simple",
        "start_at_step": 0,
        "end_at_step": 2,
        "return_with_leftover_noise": "enable",
        "model": ["9", 0],
        "positive": ["6", 0],
        "negative": ["6", 1],
        "latent_image": ["6", 2]
      },
      "class_type": "KSamplerAdvanced"
    },
    // Stage 2: Low Noise KSampler (steps 2 to 4)
    "14": {
      "inputs": {
        "add_noise": "disable",
        "noise_seed": 0,
        "steps": 4,
        "cfg": 1.0,
        "sampler_name": "euler",
        "scheduler": "simple",
        "start_at_step": 2,
        "end_at_step": 4,
        "return_with_leftover_noise": "disable",
        "model": ["12", 0],
        "positive": ["6", 0],
        "negative": ["6", 1],
        "latent_image": ["13", 0]
      },
      "class_type": "KSamplerAdvanced"
    },
    // Decode & Save Video
    "15": {
      "inputs": {
        "samples": ["14", 0],
        "vae": ["3", 0]
      },
      "class_type": "VAEDecode"
    },
    "16": {
      "inputs": {
        "fps": 16,
        "bit_depth": 8,
        "color_space": "sRGB",
        "codec": "none",
        "images": ["15", 0]
      },
      "class_type": "CreateVideo"
    },
    "17": {
      "inputs": {
        "filename_prefix": "video/VPAI_Runway_Wan22",
        "format": "auto",
        "format.codec": "auto",
        "codec": "auto",
        "video-preview": "",
        "video": ["16", 0]
      },
      "class_type": "SaveVideo"
    }
  };
}

