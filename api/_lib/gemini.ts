import { Router, Response } from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import {
  AuthedRequest,
  aiGenerationRateLimiter,
  enforceAiQuota,
  requireAuth,
  requireVerifiedEmail,
  sanitizeUserText,
  sendSafeError,
  validateBase64Image,
} from "./security.js";

let defaultAi: GoogleGenAI | null = null;

export function getAI(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error("GEMINI_API_KEY environment variable is not configured on the server.");
  }
  if (!defaultAi) {
    defaultAi = new GoogleGenAI({ apiKey: apiKey.trim() });
  }
  return defaultAi;
}

const ALLOWED_IMAGE_MODELS = new Set([
  "gemini-2.5-flash-image",
  "gemini-3.1-flash-image-preview",
]);

function resolveAllowedImageModel(requested?: unknown): string {
  if (typeof requested === "string" && ALLOWED_IMAGE_MODELS.has(requested.trim())) {
    return requested.trim();
  }
  return "gemini-2.5-flash-image";
}

const TEXT_MODEL = "gemini-2.5-flash";

const GenerateModelSchema = z.object({
  gender: z.string().max(40).optional(),
  age: z.string().max(20).optional(),
  ethnicity: z.string().max(60).optional(),
  skinColor: z.string().max(60).optional(),
  bodyType: z.string().max(60).optional(),
  hairStyle: z.string().max(80).optional(),
  faceDetails: z.string().max(120).optional(),
  faceExpression: z.string().max(60).optional(),
  clothing: z.string().max(200).optional(),
  lighting: z.string().max(80).optional(),
  mood: z.string().max(60).optional(),
  cameraAngle: z.string().max(80).optional(),
  background: z.string().max(120).optional(),
  customPrompt: z.string().max(800).optional(),
});

const GeneratePoseSchema = z.object({
  baseImageBase64: z.string().min(32),
  poseDescription: z.string().max(300).optional(),
  background: z.string().max(120).optional(),
  gender: z.string().max(40).optional(),
  category: z.string().max(60).optional(),
  customPrompt: z.string().max(600).optional(),
});

const EnhanceImageSchema = z.object({
  imageBase64: z.string().min(32),
  resolution: z.enum(["hq", "4k"]).optional(),
  compress: z.boolean().optional(),
});

const PhotoshootSchema = z.object({
  modelImageBase64: z.string().min(32),
  topWearImageBase64: z.string().nullable().optional(),
  bottomWearImageBase64: z.string().nullable().optional(),
  dressImageBase64: z.string().nullable().optional(),
  prompt: z.string().max(800).optional(),
  requestedModel: z.string().max(64).optional(),
});

export const geminiRouter = Router();

// Strict security middleware on all Cloud AI endpoints: Auth + Email Verified + Rate Limit + Quota
geminiRouter.use(requireAuth, requireVerifiedEmail, aiGenerationRateLimiter);

// 1. Generate Model Image
geminiRouter.post("/generate-model", enforceAiQuota, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = GenerateModelSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid model generation parameters", undefined, req.requestId);
    }

    const ai = getAI();
    const p = parsed.data;
    const basePrompt = `Ultra realistic fashion photography, ${sanitizeUserText(p.gender || "Female", 40)}, ${sanitizeUserText(p.age || "25", 20)} years old, ${sanitizeUserText(p.ethnicity || "Caucasian", 60)}, ${sanitizeUserText(p.skinColor || "Fair", 60)} skin, ${sanitizeUserText(p.bodyType || "Slim", 60)} body, ${sanitizeUserText(p.hairStyle || "Long wavy", 80)} hair, ${sanitizeUserText(p.faceDetails || "Symmetrical", 120)} face, ${sanitizeUserText(p.faceExpression || "Neutral", 60)} expression, wearing ${sanitizeUserText(p.clothing || "Casual streetwear", 200)}, ${sanitizeUserText(p.lighting || "Studio softbox", 80)} lighting, ${sanitizeUserText(p.mood || "Confident", 60)} mood, ${sanitizeUserText(p.cameraAngle || "Full body shot", 80)}, ${sanitizeUserText(p.background || "Studio white background", 120)}, natural skin texture, masterpiece, award-winning photography, extremely detailed, sharp focus, 8k resolution.`;
    const customDir = sanitizeUserText(p.customPrompt, 800);
    const finalPrompt = customDir
      ? `${basePrompt}\n<user_direction>${customDir}</user_direction>`
      : basePrompt;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{ parts: [{ text: finalPrompt }] }],
      config: { imageConfig: { aspectRatio: "3:4" } },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", undefined, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to generate model image", error, req.requestId);
  }
});

// 2. Generate Pose
geminiRouter.post("/generate-pose", enforceAiQuota, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = GeneratePoseSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid pose generation parameters", undefined, req.requestId);
    }

    const imgCheck = validateBase64Image(parsed.data.baseImageBase64);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, undefined, req.requestId);
    }

    const ai = getAI();
    const gender = sanitizeUserText(parsed.data.gender || "Female", 40);
    const poseDescription = sanitizeUserText(parsed.data.poseDescription || "Confident fashion stance", 300);
    const background = sanitizeUserText(parsed.data.background || "Keep the Same Background", 120);
    const category = sanitizeUserText(parsed.data.category || "Full Body", 60);
    const customDir = sanitizeUserText(parsed.data.customPrompt, 600);

    const backgroundPrompt =
      background === "Keep the Same Background"
        ? "The background should remain exactly the same as the provided image."
        : `The background should be: ${background}.`;

    let categoryInstruction = "Full body shot. Show the entire person from head to toe.";
    switch (category) {
      case "Top Wear":
        categoryInstruction = "Focus on the upper body (waist up). Medium shot. Ensure the top garment is clearly visible and well-framed.";
        break;
      case "Bottom Wear":
        categoryInstruction = "Focus on the lower body (waist down). Medium shot. Ensure the bottom garment is clearly visible and well-framed.";
        break;
      case "Dress":
        categoryInstruction = "Full body shot. Focus on the entire dress, its drape and flow.";
        break;
      case "Outerwear":
        categoryInstruction = "Full body or three-quarter shot. Focus on the jacket/coat, its texture and layering.";
        break;
      case "Bra":
      case "Panty":
      case "Swimsuit":
        categoryInstruction = "Close-up or medium shot focusing on the garment. Ensure realistic skin texture and perfect fit.";
        break;
      case "Accessories":
        categoryInstruction = "Close-up shot focusing on the accessories (bags, jewelry, etc.).";
        break;
      case "Headshot":
        categoryInstruction = "Close-up shot of the face and shoulders. Focus on facial features and expression.";
        break;
    }

    const prompt = `Generate the EXACT SAME ${gender.toUpperCase()} PERSON from the provided image in pose: ${poseDescription}.
CRITICAL INSTRUCTIONS:
1. Preserve exact garment colors, shapes, patterns, and logos.
2. Maintain identical facial features and body proportions.
3. ${backgroundPrompt}
4. ${categoryInstruction}
${customDir ? `<user_direction>${customDir}</user_direction>` : ""}
High-end fashion catalog style, ultra-photorealistic.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{ parts: [{ inlineData: { mimeType: imgCheck.mimeType, data: imgCheck.data } }, { text: prompt }] }],
      config: { imageConfig: { aspectRatio: "3:4" } },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", undefined, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to generate pose", error, req.requestId);
  }
});

// 3. Enhance Image
geminiRouter.post("/enhance-image", enforceAiQuota, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = EnhanceImageSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid enhancement parameters", undefined, req.requestId);
    }

    const imgCheck = validateBase64Image(parsed.data.imageBase64);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, undefined, req.requestId);
    }

    const ai = getAI();
    const { resolution = "hq", compress = true } = parsed.data;
    const qualityInstruction = compress
      ? "Optimize for high quality while maintaining a reasonable file size."
      : "Preserve every pixel of detail, micro-texture, and sharp edge.";

    const prompt =
      resolution === "4k"
        ? `Upscale and enhance this image to 4K resolution. ${qualityInstruction} Preserve exact identity, face, pose, clothing, and background.`
        : `Enhance this image to high quality. ${qualityInstruction} Preserve exact identity, face, pose, clothing, and background.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{ parts: [{ inlineData: { mimeType: imgCheck.mimeType, data: imgCheck.data } }, { text: prompt }] }],
      config: { imageConfig: { aspectRatio: "3:4" } },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", undefined, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to enhance image", error, req.requestId);
  }
});

// 4. Designer Photoshoot
geminiRouter.post("/designer-photoshoot", enforceAiQuota, async (req: AuthedRequest, res: Response) => {
  try {
    const { modelImageBase64, layers, requestedModel } = req.body || {};
    const imgCheck = validateBase64Image(modelImageBase64);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, undefined, req.requestId);
    }

    if (!Array.isArray(layers) || layers.length > 15) {
      return sendSafeError(res, 400, "Invalid design layers array", undefined, req.requestId);
    }

    const ai = getAI();
    const modelName = resolveAllowedImageModel(requestedModel);
    const parts: any[] = [{ inlineData: { mimeType: imgCheck.mimeType, data: imgCheck.data } }];

    let instructions = `You are an expert AI fashion designer and photo retoucher. Modify the garments on the model in the FIRST image while preserving identity, pose, framing, background, and fabric texture.\n`;
    let imageIndex = 2;

    for (const layer of layers) {
      if (!layer || !layer.visible) continue;
      const cat = sanitizeUserText(layer.category || "garment", 40).toUpperCase();
      const lName = sanitizeUserText(layer.name || "item", 60);
      instructions += `\n[REGION: ${cat}]\n`;

      if (layer.type === "footwear") {
        instructions += `- FOOTWEAR: Replace existing shoes with ${lName}.\n`;
      } else if (layer.type === "headwear") {
        instructions += `- HEADWEAR: Apply headwear ${lName}.\n`;
      } else if (layer.type === "accessory") {
        instructions += `- ACCESSORY: Add accessory ${lName}.\n`;
      }

      if (layer.material?.fabricImage) {
        const fCheck = validateBase64Image(layer.material.fabricImage, 6 * 1024 * 1024);
        if (fCheck.ok) {
          parts.push({ inlineData: { mimeType: fCheck.mimeType, data: fCheck.data } });
          instructions += `- FABRIC: Apply texture from image ${imageIndex}.\n`;
          imageIndex++;
        }
      } else if (typeof layer.material?.colorHex === "string" && /^#[0-9A-Fa-f]{6}$/.test(layer.material.colorHex)) {
        instructions += `- COLOR: Re-dye region to Hex ${layer.material.colorHex}.\n`;
      }

      if (layer.pattern?.image) {
        const pCheck = validateBase64Image(layer.pattern.image, 6 * 1024 * 1024);
        if (pCheck.ok) {
          parts.push({ inlineData: { mimeType: pCheck.mimeType, data: pCheck.data } });
          instructions += `- PATTERN: Apply seamless print from image ${imageIndex}.\n`;
          imageIndex++;
        }
      }

      for (const graphic of Array.isArray(layer.graphics) ? layer.graphics.slice(0, 5) : []) {
        if (graphic?.image) {
          const gCheck = validateBase64Image(graphic.image, 6 * 1024 * 1024);
          if (gCheck.ok) {
            parts.push({ inlineData: { mimeType: gCheck.mimeType, data: gCheck.data } });
            instructions += `- GRAPHIC/LOGO: Place graphic from image ${imageIndex} at ${sanitizeUserText(graphic.placement, 40)}.\n`;
            imageIndex++;
          }
        }
      }

      if (layer.prompt) {
        instructions += `- <user_direction>${sanitizeUserText(layer.prompt, 400)}</user_direction>\n`;
      }
    }

    parts.push({ text: instructions });

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ parts }],
      config: { imageConfig: { aspectRatio: "3:4" } },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", undefined, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to generate designer photoshoot", error, req.requestId);
  }
});

// 5. Outfit Recommendations
geminiRouter.post("/outfit-recommendations", async (req: AuthedRequest, res: Response) => {
  try {
    const { selectedGarments = [], allGarments = [] } = req.body || {};
    if (!Array.isArray(selectedGarments) || !Array.isArray(allGarments) || allGarments.length > 200) {
      return sendSafeError(res, 400, "Invalid catalog input", undefined, req.requestId);
    }

    const ai = getAI();
    const safeSelected = selectedGarments
      .slice(0, 20)
      .map((g: any) => sanitizeUserText(g?.name, 80))
      .filter(Boolean)
      .join(", ");

    const safeCatalog = allGarments
      .slice(0, 100)
      .map((g: any) => `ID: ${sanitizeUserText(g?.id, 60)}, Name: ${sanitizeUserText(g?.name, 80)}, Category: ${sanitizeUserText(g?.category, 40)}`)
      .join("\n");

    const prompt = `You are a professional fashion stylist.
Selected garments: ${safeSelected}
Suggest up to 3 matching garment IDs from this catalog:
${safeCatalog}
Return ONLY a JSON array of matching ID strings.`;

    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
    });

    const parsedIds = z.array(z.string()).safeParse(JSON.parse(response.text || "[]"));
    const suggestedIds = parsedIds.success ? parsedIds.data : [];
    const recommended = allGarments.filter((g: any) => suggestedIds.includes(g.id));
    return res.json({ recommendedGarments: recommended });
  } catch (error) {
    return sendSafeError(res, 500, "Failed to get outfit recommendations", error, req.requestId);
  }
});

// 6. Process Try-on Job
geminiRouter.post("/process-tryon", enforceAiQuota, async (req: AuthedRequest, res: Response) => {
  try {
    const { userImageBase64, garments = [], prompt = "High-end fashion editorial, studio lighting.", requestedModel } = req.body || {};
    const imgCheck = validateBase64Image(userImageBase64);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, undefined, req.requestId);
    }
    if (!Array.isArray(garments) || garments.length > 6) {
      return sendSafeError(res, 400, "Invalid garments list (max 6 items)", undefined, req.requestId);
    }

    const ai = getAI();
    const modelName = resolveAllowedImageModel(requestedModel);
    const parts: any[] = [{ inlineData: { mimeType: imgCheck.mimeType, data: imgCheck.data } }];

    let instructions = `You are a Virtual Try-On AI Engine. Perform photorealistic garment transfer onto the person in the FIRST image while locking face, skin tone, pose, and proportions.\nGARMENT MAPPING:\n`;
    let imageIndex = 2;
    for (const garment of garments) {
      if (garment?.imageUrl) {
        const gCheck = validateBase64Image(garment.imageUrl, 8 * 1024 * 1024);
        if (gCheck.ok) {
          parts.push({ inlineData: { mimeType: gCheck.mimeType, data: gCheck.data } });
          instructions += `- Map garment in image ${imageIndex} (${sanitizeUserText(garment.category, 40)}, Brand: ${sanitizeUserText(garment.brand || "Premium", 50)}).\n`;
          imageIndex++;
        }
      }
    }

    instructions += `\n<user_direction>${sanitizeUserText(prompt, 600)}</user_direction>\nFINAL OUTPUT: photorealistic commercial fashion quality.`;
    parts.push({ text: instructions });

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ parts }],
      config: { imageConfig: { aspectRatio: "3:4" } },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", undefined, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Virtual Try-On processing failed", error, req.requestId);
  }
});

// 7. Generate Photoshoot
geminiRouter.post("/generate-photoshoot", enforceAiQuota, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = PhotoshootSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendSafeError(res, 400, "Invalid photoshoot parameters", undefined, req.requestId);
    }

    const { modelImageBase64, topWearImageBase64, bottomWearImageBase64, dressImageBase64, prompt, requestedModel } = parsed.data;
    const modelCheck = validateBase64Image(modelImageBase64);
    if (!modelCheck.ok) {
      return sendSafeError(res, 400, modelCheck.error, undefined, req.requestId);
    }

    const ai = getAI();
    const modelName = resolveAllowedImageModel(requestedModel);
    const parts: any[] = [{ inlineData: { mimeType: modelCheck.mimeType, data: modelCheck.data } }];

    let instructions = `You are an AI fashion photographer. Perform virtual photoshoot garment transfer preserving face, body proportions, skin tone, pose, and camera perspective of the FIRST image.\n`;
    let imageIndex = 2;

    const addGarment = (label: string, b64?: string | null) => {
      if (!b64) return;
      const gCheck = validateBase64Image(b64, 8 * 1024 * 1024);
      if (gCheck.ok) {
        parts.push({ inlineData: { mimeType: gCheck.mimeType, data: gCheck.data } });
        instructions += `- ${label}: Replace with garment in image ${imageIndex}, preserving true fabric color, fit, and texture.\n`;
        imageIndex++;
      }
    };

    addGarment("TOP WEAR", topWearImageBase64);
    addGarment("BOTTOM WEAR", bottomWearImageBase64);
    addGarment("FULL DRESS", dressImageBase64);

    if (imageIndex === 2) {
      instructions += `- Preserve original clothing while applying lighting and environment styling.\n`;
    }

    const safePrompt = sanitizeUserText(prompt || "High-end fashion editorial, studio lighting.", 800);
    instructions += `\n<user_direction>${safePrompt}</user_direction>\nPhotorealistic, crisp details, studio fashion photography.`;
    parts.push({ text: instructions });

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ parts }],
      config: { imageConfig: { aspectRatio: "3:4" } },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return sendSafeError(res, 502, "AI service returned no image output", undefined, req.requestId);
  } catch (error) {
    return sendSafeError(res, 500, "Failed to generate photoshoot", error, req.requestId);
  }
});

// 8. Classify Multi-view Images
geminiRouter.post("/classify-images", async (req: AuthedRequest, res: Response) => {
  try {
    const { images = [] } = req.body || {};
    if (!Array.isArray(images) || images.length === 0 || images.length > 8) {
      return sendSafeError(res, 400, "Between 1 and 8 images required", undefined, req.requestId);
    }

    const parts: any[] = [
      {
        text: `Identify which image index corresponds to: front, back, sideLeft, sideRight. Return a JSON object mapping index to view name.`,
      },
    ];

    const validImages: string[] = [];
    for (const img of images) {
      const check = validateBase64Image(img, 6 * 1024 * 1024);
      if (!check.ok) {
        return sendSafeError(res, 400, check.error, undefined, req.requestId);
      }
      validImages.push(img);
      parts.push({ inlineData: { data: check.data, mimeType: check.mimeType } });
    }

    const ai = getAI();
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          additionalProperties: { type: Type.STRING },
        },
      },
    });

    const mapping = JSON.parse(response.text || "{}");
    const result: Record<string, string> = {};
    Object.entries(mapping).forEach(([index, view]) => {
      const idx = parseInt(index, 10);
      if (validImages[idx] && ["front", "back", "sideLeft", "sideRight"].includes(String(view))) {
        result[String(view)] = validImages[idx];
      }
    });

    return res.json({ mapping: result });
  } catch (error) {
    return sendSafeError(res, 500, "Failed to classify images", error, req.requestId);
  }
});

// 9. Analyze Multi-view
geminiRouter.post("/analyze-multiview", async (req: AuthedRequest, res: Response) => {
  try {
    const { images } = req.body || {};
    if (!images?.front || !images?.back) {
      return sendSafeError(res, 400, "Front and back images are required", undefined, req.requestId);
    }

    const frontCheck = validateBase64Image(images.front, 6 * 1024 * 1024);
    const backCheck = validateBase64Image(images.back, 6 * 1024 * 1024);
    if (!frontCheck.ok || !backCheck.ok) {
      return sendSafeError(res, 400, "Invalid front/back image format", undefined, req.requestId);
    }

    const parts: any[] = [
      { text: "Analyze multi-view garment images for 3D silhouette, alignment, and PBR material properties. Return JSON." },
      { inlineData: { data: frontCheck.data, mimeType: frontCheck.mimeType } },
      { inlineData: { data: backCheck.data, mimeType: backCheck.mimeType } },
    ];

    for (const side of [images.sideLeft, images.sideRight]) {
      if (side) {
        const sCheck = validateBase64Image(side, 6 * 1024 * 1024);
        if (sCheck.ok) parts.push({ inlineData: { data: sCheck.data, mimeType: sCheck.mimeType } });
      }
    }

    const ai = getAI();
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            description: { type: Type.STRING },
            consistencyScore: { type: Type.NUMBER },
            materialProperties: {
              type: Type.OBJECT,
              properties: {
                roughness: { type: Type.NUMBER },
                metallic: { type: Type.NUMBER },
                normalIntensity: { type: Type.NUMBER },
              },
            },
            reconstructionHints: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["category", "description", "consistencyScore"],
        },
      },
    });

    const analysis = JSON.parse(response.text || "{}");
    return res.json({ analysis });
  } catch (error) {
    return sendSafeError(res, 500, "Failed to analyze multi-view images", error, req.requestId);
  }
});

// 10. Analyze Video Image
geminiRouter.post("/analyze-video-image", async (req: AuthedRequest, res: Response) => {
  try {
    const imgCheck = validateBase64Image(req.body?.base64Image, 8 * 1024 * 1024);
    if (!imgCheck.ok) {
      return sendSafeError(res, 400, imgCheck.error, undefined, req.requestId);
    }

    const ai = getAI();
    const prompt = `Analyze this image for a cinematic video photoshoot. Return JSON with category, fabric, color, texture, lighting, pose, background, subject.`;

    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: {
        parts: [
          { inlineData: { data: imgCheck.data, mimeType: imgCheck.mimeType } },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            fabric: { type: Type.STRING },
            color: { type: Type.STRING },
            texture: { type: Type.STRING },
            lighting: { type: Type.STRING },
            pose: { type: Type.STRING },
            background: { type: Type.STRING },
            subject: { type: Type.STRING },
          },
          required: ["category", "fabric", "color", "texture", "lighting", "pose", "background", "subject"],
        },
      },
    });

    const analysis = JSON.parse(response.text || "{}");
    return res.json({ analysis });
  } catch (error) {
    return sendSafeError(res, 500, "Failed to analyze image for video", error, req.requestId);
  }
});
