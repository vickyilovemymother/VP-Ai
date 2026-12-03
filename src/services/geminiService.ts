import { getAuthToken } from "./authService";
import { Garment } from "../types";

function isLocalRuntimeHost(): boolean {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

const defaultMode =
  import.meta.env.VITE_MODE ||
  (isLocalRuntimeHost() ? 'local' : 'gemini');

let currentMode = localStorage.getItem('VPAI_GEN_MODE') || defaultMode;

export function setGenerationMode(mode: 'gemini' | 'local') {
  currentMode = mode;
  localStorage.setItem('VPAI_GEN_MODE', mode);
}

export function getGenerationMode(): 'gemini' | 'local' {
  // In public SaaS production (non-localhost), default to Cloud API unless user explicitly has local proxy
  if (!isLocalRuntimeHost() && !localStorage.getItem('VPAI_GEN_MODE')) {
    return 'gemini';
  }
  return (currentMode as 'gemini' | 'local') || defaultMode as 'gemini' | 'local';
}

export const getLocalProxyUrl = () => {
  return localStorage.getItem('VPAI_LOCAL_PROXY_URL') ||
    import.meta.env.VITE_LOCAL_PROXY_URL ||
    'http://localhost:3000';
};

async function buildAuthHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...extra };
  const token = await getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchStudioHistory(): Promise<any[]> {
  try {
    const headers = await buildAuthHeaders();
    const res = await fetch('/api/storage/history', { headers });
    if (!res.ok) return [];
    return await res.json();
  } catch (err) {
    console.error('Failed to fetch studio history:', err);
    return [];
  }
}

export async function deleteStudioHistoryItem(id: string): Promise<boolean> {
  try {
    const headers = await buildAuthHeaders();
    const res = await fetch(`/api/storage/item/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers,
    });
    return res.ok;
  } catch (err) {
    console.error('Failed to delete studio item:', err);
    return false;
  }
}

export async function clearProjectMediaApi(projectId?: string, type?: string): Promise<{ success: boolean; deletedCount: number }> {
  try {
    const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/storage/clear-project', {
      method: 'DELETE',
      headers,
      body: JSON.stringify({ projectId, type }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('Failed to clear project media:', err);
    return { success: false, deletedCount: 0 };
  }
}

export async function fetchComfyGpuStats(): Promise<{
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
}> {
  try {
    const headers = await buildAuthHeaders();
    const res = await fetch('/api/comfy/stats', { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return {
      connected: false,
      gpuName: 'Studio Inference Runtime',
      vramTotalGB: 0,
      vramFreeGB: 0,
      vramUsedGB: 0,
      vramPercent: 0,
      systemRamTotalGB: 0,
      systemRamFreeGB: 0,
      comfyVersion: 'Standby',
      queueRemaining: 0,
      models: [],
    };
  }
}

export async function callLocalProxy(prompt: string, image?: string, task: 'text' | 'image' | 'pose' = 'text') {
  const activeProxyUrl = getLocalProxyUrl();
  let baseUrl = activeProxyUrl ? activeProxyUrl.trim() : 'http://localhost:3000';
  if (baseUrl.endsWith('/')) {
    baseUrl = baseUrl.slice(0, -1);
  }
  if (!baseUrl.startsWith('http')) {
    baseUrl = `https://${baseUrl}`;
  }

  const proxyKey = sessionStorage.getItem('VPAI_LOCAL_PROXY_KEY') || '';

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(proxyKey ? { 'x-api-key': proxyKey } : {}),
    },
    body: JSON.stringify({ prompt, image, task }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    throw new Error(err.error || 'Local inference request failed');
  }

  return await response.json();
}

export async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2, initialDelay = 1500): Promise<T> {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      const msg = String(error?.message || error);
      // Never retry auth or quota rejection errors
      if (msg.includes('Authentication required') || msg.includes('401') || msg.includes('403') || msg.includes('quota')) {
        throw error;
      }

      const isTransient = msg.includes('500') || msg.includes('502') || msg.includes('503');
      if (isTransient && i < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, i);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

export async function postToGeminiApi<T>(endpoint: string, body: any): Promise<T> {
  const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
  const response = await fetch(`/api/gemini/${endpoint}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({ error: `Server error HTTP ${response.status}` }));
    throw new Error(errData.error || `Server error ${response.status}`);
  }

  return response.json();
}

export async function generateModelImage(params: {
  gender: string;
  age: string;
  ethnicity: string;
  skinColor: string;
  bodyType: string;
  hairStyle: string;
  faceDetails: string;
  faceExpression: string;
  clothing: string;
  lighting: string;
  mood: string;
  cameraAngle: string;
  background: string;
  customPrompt?: string;
  footType?: string;
  footwearType?: string;
  customSize?: boolean;
  width?: number;
  height?: number;
  enableUpscale?: boolean;
  scaleMultiplier?: number;
  projectId?: string;
}) {
  const mode = getGenerationMode();

  if (mode === 'local' && isLocalRuntimeHost()) {
    return withRetry(async () => {
      const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
      const comfyRes = await fetch('/api/comfy/generate-model', {
        method: 'POST',
        headers,
        body: JSON.stringify(params),
      });

      if (comfyRes.ok) {
        const data = await comfyRes.json();
        if (data.url) return data.url;
        if (data.image) return data.image;
      } else if (comfyRes.status === 401 || comfyRes.status === 403 || comfyRes.status === 429) {
        const err = await comfyRes.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${comfyRes.status}`);
      }

      const data = await postToGeminiApi<{ image: string }>('generate-model', params);
      if (!data.image) throw new Error('No image data returned from API');
      return data.image;
    });
  }

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('generate-model', params);
    if (!data.image) {
      throw new Error('No image data returned from API');
    }
    return data.image;
  });
}

export async function upscaleImageApi(params: {
  imageSrc: string;
  scaleMultiplier?: number;
  seed?: number;
  colorCorrectionMethod?: string;
  projectId?: string;
}): Promise<{ url: string; image?: string; id?: string; scaleMultiplier?: number }> {
  const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/comfy/upscale', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Upscale failed');
  }
  return await res.json();
}

export async function generatePose(
  baseImageBase64: string,
  poseDescription: string,
  background: string,
  gender: string = 'Female',
  category: string = 'Full Body',
  modelDetails?: any,
  customPrompt?: string,
  scaleMultiplier?: number,
  enableUpscale: boolean = false
) {
  const mode = getGenerationMode();

  if (mode === 'local' && isLocalRuntimeHost()) {
    return withRetry(async () => {
      const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
      const comfyRes = await fetch('/api/comfy/generate-pose', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          baseImageBase64,
          poseDescription,
          background,
          gender,
          category,
          modelDetails,
          customPrompt,
          scaleMultiplier,
          enableUpscale,
        }),
      });

      if (comfyRes.ok) {
        const data = await comfyRes.json();
        if (data.url) return data.url;
        if (data.image) return data.image;
      } else if (comfyRes.status === 401 || comfyRes.status === 403 || comfyRes.status === 429) {
        const err = await comfyRes.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${comfyRes.status}`);
      }

      const data = await postToGeminiApi<{ image: string }>('generate-pose', {
        baseImageBase64,
        poseDescription,
        background,
        gender,
        category,
        customPrompt,
      });
      return data.image;
    });
  }

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('generate-pose', {
      baseImageBase64,
      poseDescription,
      background,
      gender,
      category,
      customPrompt,
    });
    if (!data.image) {
      throw new Error('No image data returned from API');
    }
    return data.image;
  });
}

export async function enhanceImage(imageBase64: string, resolution: 'hq' | '4k', compress: boolean = true): Promise<string> {
  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('enhance-image', {
      imageBase64,
      resolution,
      compress,
    });
    if (!data.image) {
      throw new Error('No image data returned from API');
    }
    return data.image;
  });
}

export async function generateDesignerPhotoshoot(modelImageBase64: string, layers: any[]) {
  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('designer-photoshoot', {
      modelImageBase64,
      layers,
    });
    if (!data.image) {
      throw new Error('No image data returned from API');
    }
    return data.image;
  });
}

export async function getOutfitRecommendations(selectedGarments: Garment[], allGarments: Garment[]): Promise<Garment[]> {
  try {
    const data = await postToGeminiApi<{ recommendedGarments: Garment[] }>('outfit-recommendations', {
      selectedGarments,
      allGarments,
    });
    return data.recommendedGarments || [];
  } catch (error) {
    console.error('Error getting recommendations:', error);
    return [];
  }
}

export async function processTryOnJob(
  userImageBase64: string,
  garments: any[],
  prompt: string = 'High-end fashion editorial, studio lighting.'
) {
  const mode = getGenerationMode();

  if (mode === 'local' && isLocalRuntimeHost() && garments.length > 0 && garments[0].image_url) {
    try {
      const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
      const comfyRes = await fetch('/api/comfy/generate-photoshoot', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          modelImageBase64: userImageBase64,
          garmentImageBase64: garments[0].image_url,
          prompt,
        }),
      });

      if (comfyRes.ok) {
        const data = await comfyRes.json();
        if (data.url) return data.url;
        if (data.image) return data.image;
      }
    } catch (e) {
      console.warn('Local render unavailable, routing through Cloud API:', e);
    }
  }

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('process-tryon', {
      userImageBase64,
      garments,
      prompt,
    });
    if (!data.image) {
      throw new Error('AI Pipeline failed to generate result');
    }
    return data.image;
  });
}

export async function generatePhotoshoot(
  modelImageBase64: string,
  topWearImageBase64: string | null,
  bottomWearImageBase64: string | null,
  dressImageBase64: string | null,
  prompt: string,
  modelDetails?: any,
  jacketImageBase64?: string | null,
  shoesImageBase64?: string | null,
  accessoriesImageBase64?: string | null,
  negativePrompt?: string,
  width?: number,
  height?: number,
  bagImageBase64?: string | null,
  customSize?: boolean,
  scaleMultiplier?: number,
  enableUpscale: boolean = false
) {
  const mode = getGenerationMode();
  const garmentToUse = topWearImageBase64 || dressImageBase64 || bottomWearImageBase64 || jacketImageBase64 || bagImageBase64;

  if (mode === 'local' && isLocalRuntimeHost()) {
    const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
    const comfyRes = await fetch('/api/comfy/generate-photoshoot', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        modelImageBase64,
        topWearImageBase64,
        bottomWearImageBase64,
        dressImageBase64,
        jacketImageBase64,
        shoesImageBase64,
        accessoriesImageBase64,
        bagImageBase64,
        garmentImageBase64: garmentToUse,
        prompt: prompt || (garmentToUse ? 'Vogue editorial photoshoot, realistic drape and fold' : 'High-fashion editorial photoshoot, studio lighting'),
        modelDetails,
        negativePrompt,
        width,
        height,
        customSize: !!customSize,
        scaleMultiplier,
        enableUpscale,
      }),
    });

    if (comfyRes.ok) {
      const data = await comfyRes.json();
      if (data.url) return data.url;
      if (data.image) return data.image;
    } else if (comfyRes.status === 401 || comfyRes.status === 403 || comfyRes.status === 429) {
      const err = await comfyRes.json().catch(() => ({}));
      throw new Error(err.error || `HTTP ${comfyRes.status}`);
    }
  }

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('generate-photoshoot', {
      modelImageBase64,
      topWearImageBase64,
      bottomWearImageBase64,
      dressImageBase64,
      prompt,
    });
    if (!data.image) {
      throw new Error('No image data returned from API');
    }
    return data.image;
  });
}
