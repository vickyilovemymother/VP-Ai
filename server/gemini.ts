import { Router, Request, Response } from "express";
import { GoogleGenAI, Type } from "@google/genai";

let defaultAi: GoogleGenAI | null = null;

export function getAI(customKey?: string): GoogleGenAI {
  const apiKey = customKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not configured on the server.");
  }
  if (customKey) {
    return new GoogleGenAI({ apiKey: customKey });
  }
  if (!defaultAi) {
    defaultAi = new GoogleGenAI({ apiKey });
  }
  return defaultAi;
}

export const geminiRouter = Router();

function getApiKeyFromReq(req: Request): string | undefined {
  const keyHeader = req.headers["x-gemini-api-key"];
  if (typeof keyHeader === "string" && keyHeader.trim().length > 0) {
    return keyHeader.trim();
  }
  return undefined;
}

// 1. Generate Model Image
geminiRouter.post("/generate-model", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const params = req.body || {};

    const basePrompt = `Ultra realistic fashion photography, ${params.gender || 'Female'}, ${params.age || '25'} years old, ${params.ethnicity || 'Caucasian'}, ${params.skinColor || 'Fair'} skin, ${params.bodyType || 'Slim'} body, ${params.hairStyle || 'Long wavy'} hair, ${params.faceDetails || 'Symmetrical'} face, ${params.faceExpression || 'Neutral'} expression, wearing ${params.clothing || 'Casual streetwear'}, ${params.lighting || 'Studio softbox'} lighting, ${params.mood || 'Confident'} mood, ${params.cameraAngle || 'Full body shot'}, ${params.background || 'Studio white background'}, natural skin texture, masterpiece, award-winning photography, extremely detailed, sharp focus, 8k resolution.`;
    const finalPrompt = params.customPrompt ? `${basePrompt} ${params.customPrompt}` : basePrompt;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{ parts: [{ text: finalPrompt }] }],
      config: {
        imageConfig: {
          aspectRatio: "3:4"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return res.status(502).json({ error: "No image data returned from Gemini API" });
  } catch (error: any) {
    console.error("Error in /generate-model:", error);
    return res.status(500).json({ error: error.message || "Failed to generate model image" });
  }
});

// 2. Generate Pose
geminiRouter.post("/generate-pose", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { baseImageBase64, poseDescription, background, gender = "Female", category = "Full Body" } = req.body;

    if (!baseImageBase64) {
      return res.status(400).json({ error: "baseImageBase64 is required" });
    }

    const base64Data = baseImageBase64.includes(",") ? baseImageBase64.split(",")[1] : baseImageBase64;
    const backgroundPrompt = background === 'Keep the Same Background'
      ? 'The background should remain exactly the same as the provided image.'
      : `The background should be: ${background}.`;

    let categoryInstruction = "";
    switch (category) {
      case 'Top Wear':
        categoryInstruction = "Focus on the upper body (waist up). Medium shot. Ensure the top garment is clearly visible and well-framed.";
        break;
      case 'Bottom Wear':
        categoryInstruction = "Focus on the lower body (waist down). Medium shot. Ensure the pants/skirt/bottom garment is clearly visible and well-framed.";
        break;
      case 'Dress':
        categoryInstruction = "Full body shot. Focus on the entire dress, its drape and flow.";
        break;
      case 'Outerwear':
        categoryInstruction = "Full body or three-quarter shot. Focus on the jacket/coat, its texture and layering.";
        break;
      case 'Bra':
      case 'Panty':
      case 'Swimsuit':
        categoryInstruction = "Close-up or medium shot focusing on the intimate wear/swimwear. Ensure realistic skin texture and perfect fit.";
        break;
      case 'Accessories':
        categoryInstruction = "Close-up shot focusing on the accessories (bags, jewelry, etc.).";
        break;
      case 'Headshot':
        categoryInstruction = "Close-up shot of the face and shoulders. Focus on facial features and expression.";
        break;
      default:
        categoryInstruction = "Full body shot. Show the entire person from head to toe.";
    }

    const prompt = `Generate the EXACT SAME ${gender.toUpperCase()} PERSON from the provided image but in a different pose: ${poseDescription}. 

CRITICAL INSTRUCTIONS:
1. You MUST preserve the exact same garment colors, shapes, patterns, and logos as the original image.
2. The clothing must look identical to the reference image. Do not change the outfit.
3. Maintain identical facial features and body proportions.
4. ${backgroundPrompt}
5. ${categoryInstruction}

High-end fashion catalog style, ultra-photorealistic, 8k resolution.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{
        parts: [
          { inlineData: { mimeType: "image/png", data: base64Data } },
          { text: prompt }
        ]
      }],
      config: {
        imageConfig: {
          aspectRatio: "3:4"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return res.status(502).json({ error: "No image data returned from Gemini API" });
  } catch (error: any) {
    console.error("Error in /generate-pose:", error);
    return res.status(500).json({ error: error.message || "Failed to generate pose" });
  }
});

// 3. Enhance Image
geminiRouter.post("/enhance-image", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { imageBase64, resolution, compress = true } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: "imageBase64 is required" });
    }

    const qualityInstruction = compress 
      ? "Optimize for high quality while maintaining a reasonable file size."
      : "MAXIMUM QUALITY: Do not compress. Preserve every single pixel of detail, micro-texture, and sharp edge. This is for a high-end production photoshoot.";

    const prompt = resolution === '4k' 
      ? `Upscale and enhance this image to 4K resolution. ${qualityInstruction} Make it ultra-photorealistic, highly detailed, sharp focus, masterpiece quality. Preserve the exact identity, face, pose, clothing, and background perfectly. Only improve the texture, lighting, and resolution quality.`
      : `Enhance this image to high quality. ${qualityInstruction} Make it photorealistic, detailed, and sharp. Preserve the exact identity, face, pose, clothing, and background perfectly. Improve the lighting and texture.`;

    const base64Data = imageBase64.includes(",") ? imageBase64.split(",")[1] : imageBase64;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [{
        parts: [
          { inlineData: { mimeType: "image/png", data: base64Data } },
          { text: prompt }
        ]
      }],
      config: {
        imageConfig: {
          aspectRatio: "3:4"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return res.status(502).json({ error: "No image data returned from Gemini API" });
  } catch (error: any) {
    console.error("Error in /enhance-image:", error);
    return res.status(500).json({ error: error.message || "Failed to enhance image" });
  }
});

// 4. Designer Photoshoot
geminiRouter.post("/designer-photoshoot", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { modelImageBase64, layers, requestedModel } = req.body;

    if (!modelImageBase64) {
      return res.status(400).json({ error: "modelImageBase64 is required" });
    }

    const modelName = requestedModel || "gemini-2.5-flash-image";
    const parts: any[] = [];

    const base64Data = modelImageBase64.includes(",") ? modelImageBase64.split(",")[1] : modelImageBase64;
    parts.push({
      inlineData: {
        mimeType: "image/png",
        data: base64Data,
      }
    });

    let instructions = `You are an expert AI fashion designer and high-end photo retoucher. Your task is to modify the garments on the model in the FIRST image while maintaining absolute photorealism.

CRITICAL CONSTRAINTS:
1. IDENTITY & POSE LOCK: You MUST preserve the exact face, identity, body proportions, skin tone, pose, and camera perspective of the person in the FIRST image.
2. NO CROPPING: The output image MUST have the exact same framing, position, and dimensions as the input image. Do not zoom in or out.
3. BACKGROUND PRESERVATION: Keep the background exactly as it is in the FIRST image.
4. FABRIC DETAIL PRESERVATION: When changing colors or patterns, you MUST preserve all original fabric details: shadows, highlights, folds, wrinkles, and texture. The garment should look "re-dyed" or "re-printed", not replaced by a flat color.

DESIGNER MODE SPECIFICATIONS:
Apply the following modifications to specific garment regions using precise segmentation:
`;

    let imageIndex = 2;
    for (const layer of (layers || [])) {
      if (!layer.visible) continue;
      instructions += `\n[REGION: ${layer.category.toUpperCase()}]\n`;

      if (layer.type === 'footwear') {
        instructions += `- FOOTWEAR: Replace the existing shoes with high-end ${layer.name}. Ensure perfect perspective and integration with the floor.\n`;
      } else if (layer.type === 'headwear') {
        instructions += `- HEADWEAR: Add/Replace the headwear with a ${layer.name}. Ensure it sits realistically on the head, casting appropriate shadows on the face/forehead.\n`;
      } else if (layer.type === 'accessory') {
        instructions += `- ACCESSORY: Add a ${layer.name} to the appropriate body part (e.g., wrist for watch, neck for chain). Ensure realistic metallic/material reflections.\n`;
      }

      if (layer.material?.fabricImage) {
        const fData = layer.material.fabricImage.includes(",") ? layer.material.fabricImage.split(",")[1] : layer.material.fabricImage;
        parts.push({ inlineData: { mimeType: "image/png", data: fData } });
        instructions += `- FABRIC: Apply the texture from image ${imageIndex} to this region.
          - Scale: ${layer.material.textureScale || 1}
          - Rotation: ${layer.material.rotation || 0} degrees
          - Requirement: Ensure it wraps realistically around the body, following all 3D contours.\n`;
        imageIndex++;
      } else if (layer.material?.colorHex) {
        instructions += `- COLOR: Re-dye this region to the EXACT Hex Code ${layer.material.colorHex}.
          - Requirement: This is for production, so color accuracy is paramount.
          - Requirement: Maintain all original shadows, highlights, and micro-folds for a realistic look. The fabric should look identical to the original, just in the new color.\n`;
      }

      if (layer.pattern?.image) {
        const pData = layer.pattern.image.includes(",") ? layer.pattern.image.split(",")[1] : layer.pattern.image;
        parts.push({ inlineData: { mimeType: "image/png", data: pData } });
        instructions += `- PATTERN: Apply a SEAMLESS all-over print using image ${imageIndex}.
          - Scale: ${layer.pattern.scale || 1}
          - Rotation: ${layer.pattern.rotation || 0} degrees
          - Requirement: The pattern MUST follow the garment's 3D contours and folds perfectly.\n`;
        imageIndex++;
      }

      for (const graphic of (layer.graphics || [])) {
        if (graphic.image) {
          const gData = graphic.image.includes(",") ? graphic.image.split(",")[1] : graphic.image;
          parts.push({ inlineData: { mimeType: "image/png", data: gData } });
          instructions += `- GRAPHIC/LOGO: Replace any existing logos in this region with the graphic from image ${imageIndex}.
            - Placement: ${graphic.placement}
            - Manual Adjustments: X=${graphic.x}, Y=${graphic.y}, Scale=${graphic.scale}, Rotation=${graphic.rotation || 0} degrees
            - Requirement: The logo detailing is critical for e-commerce. It must be printed onto the fabric, following its curves and wrinkles perfectly. If the input is a PNG with transparency, preserve the transparency.\n`;
          imageIndex++;
        }
      }

      if (layer.prompt) {
        instructions += `- ADDITIONAL EDITS: ${layer.prompt}\n`;
      }
    }

    instructions += `\nFINAL QUALITY CHECK:
- The output must be indistinguishable from a real photograph.
- No blurry edges or "pasted-on" looks.
- High-end commercial fashion editorial quality.`;

    parts.push({ text: instructions });

    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [{ parts }],
        config: {
          imageConfig: {
            aspectRatio: "3:4"
          }
        }
      });

      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
        }
      }
      return res.status(502).json({ error: "No image data returned from Gemini API" });
    } catch (apiErr: any) {
      if (modelName !== "gemini-2.5-flash-image") {
        // Fallback to stable model
        console.warn("Falling back to gemini-2.5-flash-image for designer photoshoot");
        const fallbackResponse = await ai.models.generateContent({
          model: "gemini-2.5-flash-image",
          contents: [{ parts }],
          config: {
            imageConfig: {
              aspectRatio: "3:4"
            }
          }
        });
        for (const part of fallbackResponse.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData) {
            return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
          }
        }
      }
      throw apiErr;
    }
  } catch (error: any) {
    console.error("Error in /designer-photoshoot:", error);
    return res.status(500).json({ error: error.message || "Failed to generate designer photoshoot" });
  }
});

// 5. Outfit Recommendations
geminiRouter.post("/outfit-recommendations", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { selectedGarments = [], allGarments = [] } = req.body;

    const prompt = `
      You are a professional fashion stylist. 
      The user has selected the following garments: ${selectedGarments.map((g: any) => g.name).join(', ')}.
      Based on these, suggest 3 more garments from the following catalog that would complete the outfit or look great together:
      ${allGarments.map((g: any) => `ID: ${g.id}, Name: ${g.name}, Category: ${g.category}`).join('\n')}
      
      Return ONLY a JSON array of the IDs of the suggested garments.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });

    const suggestedIds = JSON.parse(response.text || '[]');
    const recommended = allGarments.filter((g: any) => suggestedIds.includes(g.id));
    return res.json({ recommendedGarments: recommended });
  } catch (error: any) {
    console.error("Error in /outfit-recommendations:", error);
    return res.status(500).json({ error: error.message || "Failed to get outfit recommendations", recommendedGarments: [] });
  }
});

// 6. Process Try-on Job
geminiRouter.post("/process-tryon", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { userImageBase64, garments = [], prompt = "High-end fashion editorial, studio lighting.", requestedModel } = req.body;

    if (!userImageBase64) {
      return res.status(400).json({ error: "userImageBase64 is required" });
    }

    const modelName = requestedModel || "gemini-2.5-flash-image";
    const parts: any[] = [];

    const base64Data = userImageBase64.includes(",") ? userImageBase64.split(",")[1] : userImageBase64;
    parts.push({
      inlineData: {
        mimeType: "image/png",
        data: base64Data,
      }
    });

    let instructions = `You are a production-scale Virtual Try-On AI Engine. 
Your goal is to perform a photorealistic garment transfer from the provided garment images onto the person in the FIRST image.

CRITICAL PRODUCTION CONSTRAINTS:
1. IDENTITY LOCK: Preserve the exact face, skin tone, and body proportions of the person in the FIRST image.
2. POSE LOCK: Maintain the exact pose and camera angle.
3. SEAMLESS BLENDING: The garments must look like they were physically worn during the photoshoot. Pay extreme attention to shadows, folds, and skin-garment intersections (necklines, cuffs, waistlines).
4. FABRIC REALISM: Preserve the texture and material properties of the garments.

GARMENT MAPPING:
`;

    let imageIndex = 2;
    for (const garment of garments) {
      if (garment.imageUrl) {
        const gData = garment.imageUrl.includes(",") ? garment.imageUrl.split(",")[1] : garment.imageUrl;
        parts.push({
          inlineData: {
            mimeType: "image/png",
            data: gData,
          }
        });
        instructions += `- Map the garment in image ${imageIndex} (${garment.category}) onto the corresponding body region. 
          - Category: ${garment.category}
          - Brand: ${garment.brand || 'Premium'}
          - Requirement: Ensure perfect alignment with the body's 3D form.\n`;
        imageIndex++;
      }
    }

    instructions += `\nENVIRONMENT & MOOD: ${prompt}
\nFINAL OUTPUT: 4K resolution, photorealistic, commercial fashion quality.`;

    parts.push({ text: instructions });

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ parts }],
      config: {
        imageConfig: {
          aspectRatio: "3:4"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return res.status(502).json({ error: "No image data returned from Gemini API" });
  } catch (error: any) {
    console.error("Error in /process-tryon:", error);
    return res.status(500).json({ error: error.message || "Virtual Try-On processing failed" });
  }
});

// 7. Generate Photoshoot
geminiRouter.post("/generate-photoshoot", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { modelImageBase64, topWearImageBase64, bottomWearImageBase64, dressImageBase64, prompt, requestedModel } = req.body;

    if (!modelImageBase64) {
      return res.status(400).json({ error: "modelImageBase64 is required" });
    }

    const modelName = requestedModel || "gemini-2.5-flash-image";
    const parts: any[] = [];

    const base64Data = modelImageBase64.includes(",") ? modelImageBase64.split(",")[1] : modelImageBase64;
    parts.push({
      inlineData: {
        mimeType: "image/png",
        data: base64Data,
      }
    });

    let instructions = `You are an expert AI fashion photographer and retoucher. Your task is to perform a virtual photoshoot using high-fidelity garment transfer.

CRITICAL IDENTITY & PERSPECTIVE LOCK:
- You MUST preserve the exact face, identity, body proportions, and skin tone of the person in the FIRST image.
- You MUST lock and preserve the exact pose and camera perspective of the FIRST image.
- You MUST lock and preserve the background and lighting style of the FIRST image.

MATERIAL & TEXTURE FIDELITY:
- LACE & SHEER: If the garment is lace or contains sheer panels, you MUST maintain the realistic translucency and intricate patterns. Skin should be subtly visible through sheer areas.
- SHINY & SATIN: For silk, satin, or shiny fabrics, preserve the high-specular highlights and realistic sheen.
- VELVET: For velvet, capture the deep, light-absorbing soft texture and rich color depth.
- TRANSPARENT BACKGROUNDS: If a garment image has a transparent background, ignore the transparent area and only transfer the garment itself.

GARMENT REPLACEMENT INSTRUCTIONS:
`;

    let imageIndex = 2;

    if (topWearImageBase64) {
      const topData = topWearImageBase64.includes(",") ? topWearImageBase64.split(",")[1] : topWearImageBase64;
      parts.push({ inlineData: { mimeType: "image/png", data: topData } });
      instructions += `- TOP WEAR: Replace the existing top wear with the garment shown in image ${imageIndex}. Ensure realistic draping, lighting, and perfect edge blending around the skin. If it's lace/sheer, ensure skin shows through realistically.\n`;
      imageIndex++;
    }

    if (bottomWearImageBase64) {
      const bottomData = bottomWearImageBase64.includes(",") ? bottomWearImageBase64.split(",")[1] : bottomWearImageBase64;
      parts.push({ inlineData: { mimeType: "image/png", data: bottomData } });
      instructions += `- BOTTOM WEAR: Replace the existing bottom wear with the garment shown in image ${imageIndex}. Ensure realistic fit, folds, and shadows. Maintain material properties like velvet softness or satin sheen.\n`;
      imageIndex++;
    }

    if (dressImageBase64) {
      const dressData = dressImageBase64.includes(",") ? dressImageBase64.split(",")[1] : dressImageBase64;
      parts.push({ inlineData: { mimeType: "image/png", data: dressData } });
      instructions += `- FULL DRESS: Replace the entire outfit with the dress shown in image ${imageIndex}. Ensure realistic fit, draping across the body contours, and accurate shadows.\n`;
      imageIndex++;
    }

    if (!topWearImageBase64 && !bottomWearImageBase64 && !dressImageBase64) {
      instructions += `- Keep the original clothing, but apply the lighting and environment changes requested.\n`;
    }

    instructions += `\nUSER PROMPT (Lighting, Environment, Fashion Mood):\n${prompt || 'High-end fashion editorial, studio lighting.'}\n\nCRITICAL QUALITY REQUIREMENTS:\n- The output MUST be photorealistic, ultra-high definition, 4K/8K resolution quality.\n- Ensure sharp focus, intricate details, realistic skin texture, and professional studio lighting.\n- The final image must look like a high-end commercial fashion editorial, masterpiece. Do not allow any blurring, distortion, or artificial artifacts at garment edges.`;

    parts.push({ text: instructions });

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ parts }],
      config: {
        imageConfig: {
          aspectRatio: "3:4"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return res.json({ image: `data:image/png;base64,${part.inlineData.data}` });
      }
    }
    return res.status(502).json({ error: "No image data returned from Gemini API" });
  } catch (error: any) {
    console.error("Error in /generate-photoshoot:", error);
    return res.status(500).json({ error: error.message || "Failed to generate photoshoot" });
  }
});

// 8. Classify Multi-view Images
geminiRouter.post("/classify-images", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { images = [] } = req.body;

    const prompt = `You are an AI Vision Engineer. I have a set of images for 3D reconstruction. 
Identify which image corresponds to which view: front, back, sideLeft, sideRight.
Return a JSON mapping index to view name.
Example: { "0": "front", "1": "back" }`;

    const parts = [
      { text: prompt },
      ...images.map((img: string) => ({
        inlineData: { data: img.includes(",") ? img.split(",")[1] : img, mimeType: "image/png" }
      }))
    ];

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          additionalProperties: { type: Type.STRING }
        }
      }
    });

    const mapping = JSON.parse(response.text || '{}');
    const result: Record<string, string> = {};

    Object.entries(mapping).forEach(([index, view]) => {
      const idx = parseInt(index, 10);
      if (images[idx] && ['front', 'back', 'sideLeft', 'sideRight'].includes(view as string)) {
        result[view as string] = images[idx];
      }
    });

    return res.json({ mapping: result });
  } catch (error: any) {
    console.error("Error in /classify-images:", error);
    return res.status(500).json({ error: error.message || "Failed to classify images", mapping: {} });
  }
});

// 9. Analyze Multi-view
geminiRouter.post("/analyze-multiview", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { images } = req.body;

    if (!images || !images.front || !images.back) {
      return res.status(400).json({ error: "Front and back images are required for multi-view analysis" });
    }

    const prompt = `You are a Senior AI 3D Reconstruction Engineer. 
Analyze these multi-view images of a garment/object for 3D reconstruction.

Identify:
1. Silhouette consistency across views.
2. Key feature points for alignment.
3. Fabric/Material properties for PBR texture generation.
4. Geometric complexity (folds, seams, structure).

Return a JSON analysis for the reconstruction engine.`;

    const frontData = images.front.includes(",") ? images.front.split(",")[1] : images.front;
    const backData = images.back.includes(",") ? images.back.split(",")[1] : images.back;

    const parts: any[] = [
      { text: prompt },
      { inlineData: { data: frontData, mimeType: "image/png" } },
      { inlineData: { data: backData, mimeType: "image/png" } }
    ];

    if (images.sideLeft) {
      const sL = images.sideLeft.includes(",") ? images.sideLeft.split(",")[1] : images.sideLeft;
      parts.push({ inlineData: { data: sL, mimeType: "image/png" } });
    }
    if (images.sideRight) {
      const sR = images.sideRight.includes(",") ? images.sideRight.split(",")[1] : images.sideRight;
      parts.push({ inlineData: { data: sR, mimeType: "image/png" } });
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING, description: "Detected category (e.g., Shorts, T-shirt, Dress)" },
            description: { type: Type.STRING, description: "Brief description of the item detected" },
            consistencyScore: { type: Type.NUMBER },
            materialProperties: {
              type: Type.OBJECT,
              properties: {
                roughness: { type: Type.NUMBER },
                metallic: { type: Type.NUMBER },
                normalIntensity: { type: Type.NUMBER }
              }
            },
            reconstructionHints: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["category", "description", "consistencyScore"]
        }
      }
    });

    const analysis = JSON.parse(response.text || '{}');
    return res.json({ analysis });
  } catch (error: any) {
    console.error("Error in /analyze-multiview:", error);
    return res.status(500).json({ error: error.message || "Failed to analyze multi-view images", analysis: {} });
  }
});

// 10. Analyze Video Image
geminiRouter.post("/analyze-video-image", async (req: Request, res: Response) => {
  try {
    const customKey = getApiKeyFromReq(req);
    const ai = getAI(customKey);
    const { base64Image } = req.body;

    if (!base64Image) {
      return res.status(400).json({ error: "base64Image is required" });
    }

    const imgData = base64Image.includes(",") ? base64Image.split(",")[1] : base64Image;
    const prompt = `Analyze this image for a cinematic video photoshoot. 
Extract the following details in JSON format:
- category (e.g., Dress, Suit, Accessory, Person, Object)
- fabric (if applicable, e.g., Silk, Denim, Leather)
- color (primary colors and palette)
- texture (e.g., Smooth, Rough, Glossy)
- lighting (e.g., Soft studio, Dramatic, Natural)
- pose (subject's posture or arrangement)
- background (description of the setting)
- subject (main focus of the image)`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: {
        parts: [
          { inlineData: { data: imgData, mimeType: "image/png" } },
          { text: prompt }
        ]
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
            subject: { type: Type.STRING }
          },
          required: ["category", "fabric", "color", "texture", "lighting", "pose", "background", "subject"]
        }
      }
    });

    const analysis = JSON.parse(response.text || '{}');
    return res.json({ analysis });
  } catch (error: any) {
    console.error("Error in /analyze-video-image:", error);
    return res.status(500).json({ error: error.message || "Failed to analyze image for video" });
  }
});
