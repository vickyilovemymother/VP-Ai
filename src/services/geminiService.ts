import { Garment } from "../types";

let currentMode = localStorage.getItem('VPAI_GEN_MODE') || import.meta.env.VITE_MODE || 'gemini';

export function setGenerationMode(mode: 'gemini' | 'local') {
  currentMode = mode;
  localStorage.setItem('VPAI_GEN_MODE', mode);
}

export function getGenerationMode() {
  return currentMode;
}

export const getLocalProxyUrl = () => {
  return localStorage.getItem('VPAI_LOCAL_PROXY_URL') || 
    import.meta.env.VITE_LOCAL_PROXY_URL || 
    'https://refinance-hunt-kit-lucas.trycloudflare.com';
};

const LOCAL_PROXY_URL = localStorage.getItem('VPAI_LOCAL_PROXY_URL') || import.meta.env.VITE_LOCAL_PROXY_URL || 'https://refinance-hunt-kit-lucas.trycloudflare.com';
const LOCAL_PROXY_KEY = localStorage.getItem('VPAI_LOCAL_PROXY_KEY') || import.meta.env.VITE_LOCAL_PROXY_KEY;

export async function callLocalProxy(prompt: string, image?: string, task: 'text' | 'image' | 'pose' = 'text') {
  const activeProxyUrl = getLocalProxyUrl();
  if (!activeProxyUrl) {
    throw new Error("Local Proxy URL not configured. Open API Settings in the header to set your Cloudflare Tunnel URL.");
  }
  
  let baseUrl = activeProxyUrl.trim();
  if (baseUrl.endsWith('/')) {
    baseUrl = baseUrl.slice(0, -1);
  }
  if (!baseUrl.startsWith('http')) {
    baseUrl = `https://${baseUrl}`;
  }

  try {
    const response = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': LOCAL_PROXY_KEY || ''
      },
      body: JSON.stringify({ prompt, image, task })
    });
    
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: `HTTP ${response.status}: ${response.statusText}` }));
      throw new Error(err.error || 'Local Proxy Error');
    }
    
    return await response.json();
  } catch (error: any) {
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      throw new Error(`Connection Failed: Could not reach your local proxy at ${baseUrl}. \n\nPossible causes:\n1. Your local server is not running.\n2. Your Cloudflare tunnel is down.\n3. The URL in API Settings is incorrect.\n4. Your browser is blocking the request (Mixed Content).`);
    }
    throw error;
  }
}

export async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3, initialDelay = 2000): Promise<T> {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      const errorStr = JSON.stringify(error?.message || error);
      const isQuotaError = error.message?.includes('429') || 
                          error.message?.includes('RESOURCE_EXHAUSTED') ||
                          errorStr.includes('429') ||
                          errorStr.includes('RESOURCE_EXHAUSTED') ||
                          error.status === 429;
      
      const isTransientError = error.message?.includes('500') || 
                              errorStr.includes('500') ||
                              error.message?.includes('Rpc failed') ||
                              errorStr.includes('Rpc failed') ||
                              error.message?.includes('xhr error') ||
                              errorStr.includes('xhr error');

      if ((isQuotaError || isTransientError) && i < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, i);
        const reason = isQuotaError ? "Quota exceeded" : "Transient server error";
        console.warn(`AI Service: ${reason}. Retrying in ${delay}ms... (Attempt ${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      
      if (isQuotaError) {
        throw new Error("API Quota Exceeded: You've reached the limit for the shared API key. To continue generating high-quality images without limits, please select your own API key in the top bar.");
      }

      if (isTransientError) {
        throw new Error("Server Error: The AI service is currently experiencing high load or a temporary connection issue. Please try again in a few moments.");
      }
      
      throw error;
    }
  }
  throw lastError;
}

export async function postToGeminiApi<T>(endpoint: string, body: any): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const selectedKey = (window as any).aistudio?.hasSelectedApiKey ? (process.env.API_KEY || '') : '';
  if (selectedKey) {
    headers['x-gemini-api-key'] = selectedKey;
  }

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
}) {
  const basePrompt = `Ultra realistic fashion photography, ${params.gender || 'Female'}, ${params.age || '25'} years old, ${params.ethnicity || 'Caucasian'}, ${params.skinColor || 'Fair'} skin, ${params.bodyType || 'Slim'} body, ${params.hairStyle || 'Long wavy'} hair, ${params.faceDetails || 'Symmetrical'} face, ${params.faceExpression || 'Neutral'} expression, wearing ${params.clothing || 'Casual streetwear'}, ${params.lighting || 'Studio softbox'} lighting, ${params.mood || 'Confident'} mood, ${params.cameraAngle || 'Full body shot'}, ${params.background || 'Studio white background'}, natural skin texture, masterpiece, award-winning photography, extremely detailed, sharp focus, 8k resolution.`;
  
  const finalPrompt = params.customPrompt ? `${basePrompt} ${params.customPrompt}` : basePrompt;
  const mode = currentMode;

  if (mode === 'local') {
    return withRetry(async () => {
      const result = await callLocalProxy(finalPrompt, undefined, 'image');
      if (result.image) return result.image;
      if (result.text) {
        throw new Error("Local AI (Ollama) returned text instead of an image. For image generation, Stable Diffusion is required on your PC (port 7860).");
      }
      throw new Error("Local Proxy returned no data. Ensure your local server and Stable Diffusion are running.");
    });
  }

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('generate-model', params);
    if (!data.image) {
      throw new Error("No image data returned from API");
    }
    return data.image;
  });
}

export async function generatePose(baseImageBase64: string, poseDescription: string, background: string, gender: string = 'Female', category: string = 'Full Body') {
  const mode = currentMode;
 
  if (mode === 'local') {
    return withRetry(async () => {
      const prompt = `Pose: ${poseDescription}, Gender: ${gender}, Background: ${background}`;
      const result = await callLocalProxy(prompt, baseImageBase64, 'pose');
      if (result.image) return result.image;
      throw new Error("Local AI (Ollama) cannot generate images yet. For pose generation, Stable Diffusion is required on your PC (port 7860).");
    });
  }

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('generate-pose', {
      baseImageBase64,
      poseDescription,
      background,
      gender,
      category,
    });
    if (!data.image) {
      throw new Error("No image data returned from API");
    }
    return data.image;
  });
}

export async function enhanceImage(imageBase64: string, resolution: 'hq' | '4k', compress: boolean = true): Promise<string> {
  const mode = currentMode;
  if (mode === 'local') {
    return withRetry(async () => {
      const prompt = `Enhance image to ${resolution}`;
      const result = await callLocalProxy(prompt, imageBase64, 'image');
      if (result.image) return result.image;
      throw new Error("Local AI cannot enhance images yet. For image enhancement, Stable Diffusion is required on your PC (port 7860).");
    });
  }

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('enhance-image', {
      imageBase64,
      resolution,
      compress,
    });
    if (!data.image) {
      throw new Error("No image data returned from API");
    }
    return data.image;
  });
}

export async function generateDesignerPhotoshoot(
  modelImageBase64: string,
  layers: any[]
) {
  const mode = currentMode;
  if (mode === 'local') {
    return withRetry(async () => {
      const result = await callLocalProxy("Designer photoshoot modifications", modelImageBase64, 'image');
      if (result.image) return result.image;
      throw new Error("Local AI cannot generate images yet. For designer photoshoot generation, Stable Diffusion is required on your PC (port 7860).");
    });
  }

  const requestedModel = (window as any).aistudio?.hasSelectedApiKey ? "gemini-3.1-flash-image-preview" : "gemini-2.5-flash-image";

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('designer-photoshoot', {
      modelImageBase64,
      layers,
      requestedModel,
    });
    if (!data.image) {
      throw new Error("No image data returned from API");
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
  prompt: string = "High-end fashion editorial, studio lighting."
) {
  const requestedModel = (window as any).aistudio?.hasSelectedApiKey ? "gemini-3.1-flash-image-preview" : "gemini-2.5-flash-image";

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('process-tryon', {
      userImageBase64,
      garments,
      prompt,
      requestedModel,
    });
    if (!data.image) {
      throw new Error("AI Pipeline failed to generate result");
    }
    return data.image;
  });
}

export async function generatePhotoshoot(
  modelImageBase64: string,
  topWearImageBase64: string | null,
  bottomWearImageBase64: string | null,
  dressImageBase64: string | null,
  prompt: string
) {
  const mode = currentMode;
  if (mode === 'local') {
    return withRetry(async () => {
      const result = await callLocalProxy(prompt || "Photoshoot generation", modelImageBase64, 'image');
      if (result.image) return result.image;
      throw new Error("Local AI cannot generate images yet. For photoshoot generation, Stable Diffusion is required on your PC (port 7860).");
    });
  }

  const requestedModel = (window as any).aistudio?.hasSelectedApiKey ? "gemini-3.1-flash-image-preview" : "gemini-2.5-flash-image";

  return withRetry(async () => {
    const data = await postToGeminiApi<{ image: string }>('generate-photoshoot', {
      modelImageBase64,
      topWearImageBase64,
      bottomWearImageBase64,
      dressImageBase64,
      prompt,
      requestedModel,
    });
    if (!data.image) {
      throw new Error("No image data returned from API");
    }
    return data.image;
  });
}
