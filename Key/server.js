const express = require('express');
const cors = require('cors');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
app.disable('x-powered-by');

const PORT = process.env.PORT || 3001;
const API_KEY = process.env.API_KEY;
const COMFY_URL = process.env.COMFYUI_URL || 'http://127.0.0.1:8188';
const COMFY_OUTPUT_DIR = path.resolve(
  process.env.COMFY_OUTPUT_DIR ||
    'C:\\Users\\VP_Server\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Shared\\output'
);

// Fail closed if API_KEY is not configured via .env / environment
if (!API_KEY || API_KEY.trim().length < 24) {
  console.error(
    '[FATAL] Bridge server API_KEY environment variable is missing or weaker than 24 characters. Refusing to start.'
  );
  process.exit(1);
}

const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || 'https://vp-ai.vickylive.com,http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-api-key', 'Authorization'],
  })
);

app.use(express.json({ limit: '20mb' }));

// Constant-time API key verification via header ONLY (never accept query parameters)
const authenticate = (req, res, next) => {
  const provided = req.headers['x-api-key'];
  if (typeof provided !== 'string' || !provided) {
    return res.status(401).json({ error: 'Unauthorized: Missing API key' });
  }
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(API_KEY, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid API key' });
  }
  return next();
};

app.get('/api/stats', authenticate, async (_req, res) => {
  try {
    const response = await axios.get(`${COMFY_URL}/system_stats`, { timeout: 3000 });
    const dev = response.data.devices?.[0] || {};
    const vramTotal = (dev.vram_total || 25769148416) / (1024 * 1024 * 1024);
    const vramFree = (dev.vram_free || 23739376556) / (1024 * 1024 * 1024);
    res.json({
      vramTotalGB: Math.round(vramTotal * 10) / 10,
      vramFreeGB: Math.round(vramFree * 10) / 10,
      vramUsedGB: Math.round((vramTotal - vramFree) * 10) / 10,
      comfyConnected: true,
    });
  } catch {
    res.json({
      vramTotalGB: 0,
      vramFreeGB: 0,
      comfyConnected: false,
    });
  }
});

app.post('/api/generate', authenticate, async (req, res) => {
  try {
    const { prompt, image, model = 'qwen', task = 'text' } = req.body || {};
    const cleanPrompt =
      typeof prompt === 'string'
        ? prompt.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 800)
        : '';

    if (task === 'image' || task === 'pose') {
      const seed = Math.floor(Math.random() * 1000000000000000);
      const promptGraph = {
        '1': {
          inputs: { unet_name: 'qwen_image_2.1_int8_convrot.safetensors', weight_dtype: 'default' },
          class_type: 'UNETLoader',
        },
        '2': {
          inputs: { clip_name: 'qwen3vl_8b_int8_convrot.safetensors', type: 'qwen_image', device: 'default' },
          class_type: 'CLIPLoader',
        },
        '3': {
          inputs: { vae_name: 'qwen_image_2.1_vae_bf16.safetensors' },
          class_type: 'VAELoader',
        },
        '4': {
          inputs: { width: 896, height: 1152, batch_size: 1 },
          class_type: 'EmptyLatentImage',
        },
        '5': {
          inputs: { text: cleanPrompt || 'Fashion editorial photography, 8k', clip: ['2', 0] },
          class_type: 'CLIPTextEncode',
        },
        '6': {
          inputs: { text: 'ugly, blurry, deformed hands, low quality', clip: ['2', 0] },
          class_type: 'CLIPTextEncode',
        },
        '7': {
          inputs: {
            seed,
            steps: 25,
            cfg: 2.5,
            sampler_name: 'euler',
            scheduler: 'simple',
            denoise: 1.0,
            model: ['1', 0],
            positive: ['5', 0],
            negative: ['6', 0],
            latent_image: ['4', 0],
          },
          class_type: 'KSampler',
        },
        '8': {
          inputs: { samples: ['7', 0], vae: ['3', 0] },
          class_type: 'VAEDecode',
        },
        '9': {
          inputs: { filename_prefix: 'VPAI_Bridge', images: ['8', 0] },
          class_type: 'SaveImage',
        },
      };

      const queueRes = await axios.post(
        `${COMFY_URL}/prompt`,
        { prompt: promptGraph, client_id: `vpai_bridge_${Date.now()}` },
        { timeout: 10000 }
      );

      const promptId = queueRes.data.prompt_id;
      const maxWait = 90000;
      const start = Date.now();
      let outputImage = null;

      while (!outputImage && Date.now() - start < maxWait) {
        await new Promise((r) => setTimeout(r, 1000));
        try {
          const histRes = await axios.get(`${COMFY_URL}/history/${encodeURIComponent(promptId)}`);
          const outputs = histRes.data?.[promptId]?.outputs;
          if (outputs) {
            for (const k of Object.keys(outputs)) {
              if (outputs[k].images && outputs[k].images.length > 0) {
                const img = outputs[k].images[0];
                const safeSub = path.basename(img.subfolder || '');
                const safeFile = path.basename(img.filename || '');
                const imgPath = path.resolve(COMFY_OUTPUT_DIR, safeSub, safeFile);
                if (imgPath.startsWith(COMFY_OUTPUT_DIR + path.sep) && fs.existsSync(imgPath)) {
                  const buf = fs.readFileSync(imgPath);
                  outputImage = `data:image/png;base64,${buf.toString('base64')}`;
                  break;
                }
              }
            }
          }
        } catch {
          // Keep polling
        }
      }

      if (outputImage) {
        return res.json({
          image: outputImage,
          text: 'Image generated via Studio Engine',
          engine: 'local-studio',
        });
      }
      return res.status(504).json({ error: 'Generation timed out' });
    }

    // Forward text/vision requests to local Ollama if active
    try {
      const ollamaResponse = await axios.post(
        'http://127.0.0.1:11434/api/generate',
        {
          model,
          prompt: cleanPrompt,
          images: image ? [image.split(',')[1] || image] : [],
          stream: false,
        },
        { timeout: 30000 }
      );

      return res.json({ text: ollamaResponse.data.response });
    } catch {
      return res.json({ text: 'Local inference engine standby.' });
    }
  } catch (error) {
    console.error('Bridge error:', error.message);
    return res.status(500).json({ error: 'Bridge processing error' });
  }
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`VP-Ai Secure Bridge listening on http://127.0.0.1:${PORT}`);
});
