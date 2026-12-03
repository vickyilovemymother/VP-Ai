import express, { Request, Response } from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { spawnSync } from "child_process";
import { createCloudApp } from "./api/_lib/cloudApp.js";
import { BACKEND_BRANDING } from "./api/_lib/branding.js";
import {
  AuthedRequest,
  aiGenerationRateLimiter,
  enforceAiQuota,
  requireAuth,
  requireVerifiedEmail,
  resolveSafeSubpath,
  sanitizeOutputFilename,
  sanitizeUserText,
  sendSafeError,
} from "./api/_lib/security.js";
import {
  getGpuStats,
  ensureComfyUiRunning,
  saveInputImage,
  buildFashionModelDirectWorkflow,
  buildUpscale201Workflow,
  buildPhotoshootWorkflow,
  buildPoseWorkflow,
  buildWanVideoWorkflow,
  queueComfyPrompt,
  waitForPromptResult,
  getStudioHistory,
  deleteStudioMedia,
  clearProjectMedia,
} from "./server/comfyService.js";

const COMFY_OUTPUT_DIR = "C:\\Users\\VP_Server\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Shared\\output";
const STUDIO_STORAGE_DIR = path.join(process.cwd(), "data", "storage");

async function startServer() {
  const app = createCloudApp({ includeCloudFallbacks: false });
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // --- Authenticated Local GPU Telemetry Endpoint ---
  app.get("/api/comfy/stats", requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const stats = await getGpuStats();
      if (!stats.connected) {
        ensureComfyUiRunning().catch((e) => console.warn("[ComfyUI Autopilot Warning]:", e.message));
      }
      res.json(stats);
    } catch (err) {
      return sendSafeError(res, 500, "Failed to read GPU telemetry", err, req.requestId);
    }
  });

  function streamVideoFile(filePath: string, req: Request, res: Response) {
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Video file not found" });
    }
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (isNaN(start) || isNaN(end) || start < 0 || start >= fileSize || end >= fileSize || end < start) {
        res.status(416).set({ "Content-Range": `bytes */${fileSize}` });
        return res.end();
      }

      const chunksize = end - start + 1;
      const file = fs.createReadStream(filePath, { start, end });
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunksize,
        "Content-Type": "video/mp4",
        "Cache-Control": "no-cache",
      });
      file.pipe(res);
    } else {
      res.writeHead(200, {
        "Content-Length": fileSize,
        "Accept-Ranges": "bytes",
        "Content-Type": "video/mp4",
        "Cache-Control": "public, max-age=3600",
      });
      fs.createReadStream(filePath).pipe(res);
    }
  }

  // --- Safe HTTP 206 Partial Content Video Streaming ---
  app.get("/storage/videos/:filename", (req: Request, res: Response) => {
    const filename = sanitizeOutputFilename(req.params.filename, "");
    const safePath = filename ? resolveSafeSubpath(STUDIO_STORAGE_DIR, `videos/${filename}`, [".mp4", ".webm"]) : null;
    if (!safePath) return res.status(400).json({ error: "Invalid filename" });
    streamVideoFile(safePath, req, res);
  });

  app.get("/api/video/stream/:filename", (req: Request, res: Response) => {
    const filename = sanitizeOutputFilename(req.params.filename, "");
    const storagePath = filename ? resolveSafeSubpath(STUDIO_STORAGE_DIR, `videos/${filename}`, [".mp4", ".webm"]) : null;
    const publicDir = path.join(process.cwd(), "public", "assets", "videos");
    const publicPath = filename ? resolveSafeSubpath(publicDir, filename, [".mp4", ".webm"]) : null;
    const filePath = storagePath && fs.existsSync(storagePath) ? storagePath : publicPath;
    if (!filePath) return res.status(404).json({ error: "Video not found" });
    streamVideoFile(filePath, req, res);
  });

  // Serve generated studio storage assets safely (never allow dotfiles or directory listing)
  app.use(
    "/storage",
    express.static(STUDIO_STORAGE_DIR, {
      dotfiles: "deny",
      index: false,
      setHeaders: (res) => {
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      },
    })
  );

  // --- Authenticated & Tenant-Scoped Studio Storage History APIs ---
  app.get("/api/storage/history", requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const history = getStudioHistory(user.uid, user.role === "admin");
      res.json(history);
    } catch (err) {
      return sendSafeError(res, 500, "Failed to read studio history", err, req.requestId);
    }
  });

  app.delete("/api/storage/item/:id", requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const id = sanitizeOutputFilename(req.params.id, "");
      if (!id) return sendSafeError(res, 400, "Invalid item ID", undefined, req.requestId);

      const success = deleteStudioMedia(id, user.uid, user.role === "admin");
      if (!success) {
        return sendSafeError(res, 404, "Item not found or access denied", undefined, req.requestId);
      }
      res.json({ success: true });
    } catch (err) {
      return sendSafeError(res, 500, "Failed to delete media item", err, req.requestId);
    }
  });

  app.delete("/api/storage/clear-project", requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const { projectId, type } = req.body || {};
      if (!projectId && user.role !== "admin") {
        return sendSafeError(res, 400, "projectId is required", undefined, req.requestId);
      }
      const deletedCount = clearProjectMedia(
        projectId ? String(projectId) : undefined,
        type ? String(type) : undefined,
        user.uid,
        user.role === "admin"
      );
      res.json({ success: true, deletedCount });
    } catch (err) {
      return sendSafeError(res, 500, "Failed to clear project media", err, req.requestId);
    }
  });

  // --- Hardened Local GPU Generation Endpoints (Auth + Verified Email + Rate Limit + Quota) ---
  app.post(
    "/api/comfy/generate-model",
    requireAuth,
    requireVerifiedEmail,
    aiGenerationRateLimiter,
    enforceAiQuota,
    async (req: AuthedRequest, res: Response) => {
      try {
        const params = req.body || {};
        const promptSummary = `${sanitizeUserText(params.gender || "Female", 30)}, ${sanitizeUserText(params.age || "25", 10)}yo ${sanitizeUserText(params.ethnicity || "Fashion", 40)}`;

        const workflow = buildFashionModelDirectWorkflow({
          ...params,
          customPrompt: sanitizeUserText(params.customPrompt, 800),
          customSize: !!params.customSize,
          width: params.width,
          height: params.height,
        });
        const promptId = await queueComfyPrompt(workflow);
        const result = await waitForPromptResult(promptId, "model", promptSummary, {
          ...params,
          ownerId: req.authUser!.uid,
          projectId: sanitizeOutputFilename(params.projectId || "default", "default"),
          skipStudioSave: false,
        });

        return res.json({
          image: result.image,
          url: result.url,
          promptId,
          id: result.id,
          engine: BACKEND_BRANDING.engines.coreGpu,
          filename: result.filename,
        });
      } catch (err) {
        return sendSafeError(res, 500, "Studio Core Engine generation failed", err, req.requestId);
      }
    }
  );

  app.post(
    "/api/comfy/upscale",
    requireAuth,
    requireVerifiedEmail,
    aiGenerationRateLimiter,
    enforceAiQuota,
    async (req: AuthedRequest, res: Response) => {
      try {
        const {
          imageSrc,
          image,
          scaleMultiplier = 4,
          seed,
          colorCorrectionMethod = "none",
          projectId = "default",
        } = req.body || {};

        const targetImage = imageSrc || image;
        if (!targetImage) {
          return sendSafeError(res, 400, "imageSrc is required for upscaling", undefined, req.requestId);
        }

        const mult = Math.min(8, Math.max(1, Number(scaleMultiplier) || 4));
        const inputFilename = saveInputImage(targetImage, "upscale_input", true);
        const safeMethod = ["lab", "wavelet", "adain", "none"].includes(colorCorrectionMethod)
          ? colorCorrectionMethod
          : "none";

        const workflow = buildUpscale201Workflow(inputFilename, {
          scaleMultiplier: mult,
          prefix: "Studio_Upscale",
          seed: seed ? Number(seed) : undefined,
          colorCorrectionMethod: safeMethod as any,
        });

        const promptId = await queueComfyPrompt(workflow);
        const result = await waitForPromptResult(promptId, "model", `Ultra-HD ${mult}x Neural Upscale`, {
          ownerId: req.authUser!.uid,
          projectId: sanitizeOutputFilename(projectId, "default"),
          isUpscaled: true,
          scaleMultiplier: mult,
          colorCorrectionMethod: safeMethod,
        });

        res.json({
          success: true,
          url: result.url,
          image: result.image,
          promptId,
          id: result.id,
          filename: result.filename,
          scaleMultiplier: mult,
          engine: BACKEND_BRANDING.engines.standaloneUpscale(mult),
        });
      } catch (err) {
        return sendSafeError(res, 500, "Ultra-HD Neural Upscaler execution failed", err, req.requestId);
      }
    }
  );

  app.post(
    "/api/comfy/generate-photoshoot",
    requireAuth,
    requireVerifiedEmail,
    aiGenerationRateLimiter,
    enforceAiQuota,
    async (req: AuthedRequest, res: Response) => {
      try {
        const {
          modelImageBase64,
          garmentImageBase64,
          topWearImageBase64,
          bottomWearImageBase64,
          dressImageBase64,
          jacketImageBase64,
          shoesImageBase64,
          accessoriesImageBase64,
          bagImageBase64,
          prompt,
          modelDetails,
          negativePrompt,
          width,
          height,
          customSize,
        } = req.body || {};

        if (!modelImageBase64) {
          return sendSafeError(res, 400, "modelImageBase64 is required", undefined, req.requestId);
        }

        const modelFilename = saveInputImage(modelImageBase64, "model");
        const garmentData = topWearImageBase64 || dressImageBase64 || garmentImageBase64;
        const garmentFilename = garmentData ? saveInputImage(garmentData, "garment") : null;
        const bottomFilename = bottomWearImageBase64 ? saveInputImage(bottomWearImageBase64, "bottom") : null;
        const jacketFilename = jacketImageBase64 ? saveInputImage(jacketImageBase64, "jacket") : null;
        const shoesFilename = shoesImageBase64 ? saveInputImage(shoesImageBase64, "shoes") : null;
        const accessoriesFilename = accessoriesImageBase64 ? saveInputImage(accessoriesImageBase64, "accessories") : null;
        const bagFilename = bagImageBase64 ? saveInputImage(bagImageBase64, "bag") : null;

        const reqW = width ? Math.max(256, Math.min(3840, parseInt(width, 10) || 896)) : 896;
        const reqH = height ? Math.max(256, Math.min(3840, parseInt(height, 10) || 1152)) : 1152;
        let diffW = reqW;
        let diffH = reqH;

        const MAX_DIFF_DIM = 1344;
        if (customSize && (Math.max(reqW, reqH) > MAX_DIFF_DIM || reqW * reqH > 1500000)) {
          const ar = reqW / reqH;
          if (reqW >= reqH) {
            diffW = Math.round(MAX_DIFF_DIM / 32) * 32;
            diffH = Math.round(diffW / ar / 32) * 32;
          } else {
            diffH = Math.round(MAX_DIFF_DIM / 32) * 32;
            diffW = Math.round((diffH * ar) / 32) * 32;
          }
        }

        const safePrompt = sanitizeUserText(prompt, 800);
        const safeNegPrompt = sanitizeUserText(negativePrompt, 500);

        const workflow = buildPhotoshootWorkflow(
          modelFilename,
          garmentFilename,
          safePrompt,
          bottomFilename,
          modelDetails,
          jacketFilename,
          shoesFilename,
          accessoriesFilename,
          safeNegPrompt,
          diffW,
          diffH,
          bagFilename,
          !!customSize,
          1,
          false
        );
        const promptId = await queueComfyPrompt(workflow);
        const promptSummary = safePrompt || (garmentFilename ? "Fashion Virtual Photoshoot with Garments" : "High-Fashion Editorial Photoshoot");
        const result = await waitForPromptResult(promptId, "photoshoot", promptSummary, {
          prompt: safePrompt,
          hasGarment: !!garmentFilename,
          ownerId: req.authUser!.uid,
          projectId: sanitizeOutputFilename(req.body.projectId || "default", "default"),
        });

        if (customSize && (reqW !== diffW || reqH !== diffH)) {
          const diskPath = resolveSafeSubpath(STUDIO_STORAGE_DIR, `photoshoots/${path.basename(result.filename)}`, [".png"]);
          if (diskPath && fs.existsSync(diskPath)) {
            const pythonScript = path.join(process.cwd(), "server", "image_processor.py");
            const pythonExe = "C:\\Users\\VP_Server\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Installs\\ComfyUI\\ComfyUI\\.venv\\Scripts\\python.exe";
            const pyArgs = [
              pythonScript,
              "--input",
              diskPath,
              "--output",
              diskPath,
              "--width",
              reqW.toString(),
              "--height",
              reqH.toString(),
              "--compress",
              "false",
              "--format",
              "png",
            ];
            const proc = spawnSync(pythonExe, pyArgs, { encoding: "utf-8" });
            if (!proc.error && proc.status === 0) {
              const buf = fs.readFileSync(diskPath);
              result.image = `data:image/png;base64,${buf.toString("base64")}`;
            }
          }
        }

        res.json({
          image: result.image,
          url: result.url,
          promptId,
          id: result.id,
          engine: BACKEND_BRANDING.engines.coreGpu,
          filename: result.filename,
        });
      } catch (err) {
        return sendSafeError(res, 500, "Studio Core photoshoot generation failed", err, req.requestId);
      }
    }
  );

  // --- Authenticated & Path-Traversal-Hardened Multi-Resolution Export Endpoint ---
  app.post("/api/export-image", requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { imageSrc, resolution = "normal", compress = true, filename } = req.body || {};
      if (!imageSrc || typeof imageSrc !== "string") {
        return sendSafeError(res, 400, "imageSrc is required", undefined, req.requestId);
      }

      const safeMode = ["normal", "hd", "4k"].includes(String(resolution)) ? String(resolution) : "normal";
      let inputPath = "";
      let tempInputPath = "";

      if (imageSrc.startsWith("/storage/") || imageSrc.startsWith("storage/")) {
        const relPath = imageSrc.replace(/^\/?storage\//, "").split("?")[0];
        const safeResolved = resolveSafeSubpath(STUDIO_STORAGE_DIR, relPath, [".png", ".jpg", ".jpeg", ".webp"]);
        if (!safeResolved) {
          return sendSafeError(res, 400, "Invalid storage path", undefined, req.requestId);
        }
        inputPath = safeResolved;
      } else if (imageSrc.startsWith("data:") || (imageSrc.length > 500 && !imageSrc.startsWith("http") && !path.isAbsolute(imageSrc))) {
        const cleanBase64 = imageSrc.includes(",") ? imageSrc.split(",")[1] : imageSrc;
        tempInputPath = path.join(
          STUDIO_STORAGE_DIR,
          "uploads",
          `temp_exp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.png`
        );
        fs.mkdirSync(path.dirname(tempInputPath), { recursive: true });
        fs.writeFileSync(tempInputPath, Buffer.from(cleanBase64, "base64"));
        inputPath = tempInputPath;
      } else {
        // Strictly bare filename lookup (rejects absolute paths / directory traversal)
        const cleanName = sanitizeOutputFilename(imageSrc, "");
        if (!cleanName) {
          return sendSafeError(res, 400, "Invalid source filename", undefined, req.requestId);
        }
        const candidates = [
          resolveSafeSubpath(STUDIO_STORAGE_DIR, `photoshoots/${cleanName}`),
          resolveSafeSubpath(STUDIO_STORAGE_DIR, `models/${cleanName}`),
          resolveSafeSubpath(STUDIO_STORAGE_DIR, `uploads/${cleanName}`),
          resolveSafeSubpath(COMFY_OUTPUT_DIR, cleanName),
        ].filter(Boolean) as string[];

        for (const cand of candidates) {
          if (fs.existsSync(cand)) {
            inputPath = cand;
            break;
          }
        }
      }

      if (!inputPath || !fs.existsSync(inputPath)) {
        return sendSafeError(res, 404, "Source image not found on server", undefined, req.requestId);
      }

      const exportsDir = path.join(STUDIO_STORAGE_DIR, "exports");
      fs.mkdirSync(exportsDir, { recursive: true });

      const rawBase = sanitizeOutputFilename(filename || path.basename(inputPath), "export").replace(/\.(png|jpg|jpeg|webp)$/i, "");
      const modeTag = safeMode === "4k" ? "_4K" : safeMode === "hd" ? "_HD" : "_Normal";
      const isCompress = compress === true || compress === "true";
      const outExt = isCompress ? ".jpg" : ".png";
      const outFilename = sanitizeOutputFilename(`${rawBase}${modeTag}${outExt}`);
      const outputPath = resolveSafeSubpath(exportsDir, outFilename, [".jpg", ".png"]);

      if (!outputPath) {
        if (tempInputPath && fs.existsSync(tempInputPath)) fs.unlinkSync(tempInputPath);
        return sendSafeError(res, 400, "Invalid export output path", undefined, req.requestId);
      }

      const pythonScript = path.join(process.cwd(), "server", "image_processor.py");
      const pythonExe = "C:\\Users\\VP_Server\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Installs\\ComfyUI\\ComfyUI\\.venv\\Scripts\\python.exe";

      const pyArgs = [
        pythonScript,
        "--input",
        inputPath,
        "--output",
        outputPath,
        "--mode",
        safeMode,
        "--compress",
        isCompress ? "true" : "false",
        "--format",
        isCompress ? "jpg" : "png",
      ];

      const child = spawnSync(pythonExe, pyArgs, { encoding: "utf-8" });
      if (tempInputPath && fs.existsSync(tempInputPath)) {
        try {
          fs.unlinkSync(tempInputPath);
        } catch {}
      }

      if (child.error || child.status !== 0) {
        return sendSafeError(
          res,
          500,
          "Image processing failed",
          child.stderr || child.error?.message,
          req.requestId
        );
      }

      const pyResult = JSON.parse(child.stdout.trim());
      const publicUrl = `/storage/exports/${encodeURIComponent(outFilename)}`;

      res.json({
        success: true,
        url: publicUrl,
        filename: outFilename,
        width: pyResult.output_size[0],
        height: pyResult.output_size[1],
        fileSize: pyResult.file_size,
        mode: safeMode,
        compressed: isCompress,
      });
    } catch (err) {
      return sendSafeError(res, 500, "Failed to process image export", err, req.requestId);
    }
  });

  app.post(
    "/api/comfy/generate-pose",
    requireAuth,
    requireVerifiedEmail,
    aiGenerationRateLimiter,
    enforceAiQuota,
    async (req: AuthedRequest, res: Response) => {
      try {
        const { baseImageBase64, poseDescription, background, gender, category, modelDetails, customPrompt } =
          req.body || {};
        if (!baseImageBase64) {
          return sendSafeError(res, 400, "baseImageBase64 is required", undefined, req.requestId);
        }

        const modelFilename = saveInputImage(baseImageBase64, "pose_init");
        const safePose = sanitizeUserText(poseDescription || "Fashion runway pose", 250);
        const safeBg = sanitizeUserText(background, 120);
        const safeCustom = sanitizeUserText(customPrompt, 500);

        const workflow = buildPoseWorkflow(
          modelFilename,
          safePose,
          safeBg,
          sanitizeUserText(gender || "Female", 30),
          sanitizeUserText(category || "Full Body", 40),
          modelDetails,
          safeCustom,
          1,
          false
        );
        const promptId = await queueComfyPrompt(workflow);
        const promptSummary = `${safePose} (${gender || "Female"}) - ${category || "Full Body"}`;
        const result = await waitForPromptResult(promptId, "photoshoot", promptSummary, {
          poseDescription: safePose,
          background: safeBg,
          gender,
          category,
          ownerId: req.authUser!.uid,
          projectId: sanitizeOutputFilename(req.body.projectId || "default", "default"),
        });

        res.json({
          image: result.image,
          url: result.url,
          promptId,
          id: result.id,
          engine: BACKEND_BRANDING.engines.coreGpu,
          filename: result.filename,
        });
      } catch (err) {
        return sendSafeError(res, 500, "Studio Core pose generation failed", err, req.requestId);
      }
    }
  );

  app.post(
    "/api/comfy/generate-video",
    requireAuth,
    requireVerifiedEmail,
    aiGenerationRateLimiter,
    enforceAiQuota,
    async (req: AuthedRequest, res: Response) => {
      try {
        const { imageBase64, prompt, width, height, duration } = req.body || {};
        if (!imageBase64) {
          return sendSafeError(res, 400, "imageBase64 is required", undefined, req.requestId);
        }

        const inputFilename = saveInputImage(imageBase64, "video_init");
        const safePrompt = sanitizeUserText(prompt, 500);
        const w = width ? Math.max(256, Math.min(1280, parseInt(width, 10) || 480)) : 480;
        const h = height ? Math.max(256, Math.min(1280, parseInt(height, 10) || 720)) : 720;
        const dur = duration ? Math.max(1, Math.min(10, parseFloat(duration) || 3)) : 3;

        const workflow = buildWanVideoWorkflow(inputFilename, safePrompt, w, h, dur);
        const promptId = await queueComfyPrompt(workflow);
        const promptSummary = safePrompt || "Runway Video Walk";
        const result = await waitForPromptResult(promptId, "video", promptSummary, {
          prompt: safePrompt,
          engine: BACKEND_BRANDING.engines.videoEngine,
          width: w,
          height: h,
          ownerId: req.authUser!.uid,
        });

        res.json({
          success: true,
          id: result.id,
          promptId,
          engine: BACKEND_BRANDING.engines.videoEngine,
          status: "complete",
          videoUrl: result.videoUrl || result.url,
          streamUrl: result.videoUrl || result.url,
          url: result.url,
          filename: result.filename,
        });
      } catch (err) {
        return sendSafeError(res, 500, "Cinematic Runway Video Engine generation failed", err, req.requestId);
      }
    }
  );

  // Authenticated ComfyUI output reader with strict traversal protection
  app.get("/api/comfy/output/:filename", requireAuth, (req: AuthedRequest, res: Response) => {
    const filename = sanitizeOutputFilename(req.params.filename, "");
    const safePath = filename ? resolveSafeSubpath(COMFY_OUTPUT_DIR, filename, [".png", ".jpg", ".jpeg", ".webp", ".mp4"]) : null;
    if (safePath && fs.existsSync(safePath)) {
      return res.sendFile(safePath);
    }
    return res.status(404).json({ error: "Output artifact not found" });
  });

  // Serve static brand assets directory
  app.use("/assets", express.static(path.join(process.cwd(), "public", "assets")));
  app.use("/assets", express.static(path.join(process.cwd(), "assets")));

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`\n========================================================`);
    console.log(`  ${BACKEND_BRANDING.appName} v${BACKEND_BRANDING.version} Server Running`);
    console.log(`  Local URL:   http://localhost:${PORT}`);
    console.log(`========================================================\n`);

    ensureComfyUiRunning()
      .then((online) => {
        console.log(online ? `  Studio Core Engine: Online\n` : `  Studio Core Engine: Standby mode\n`);
      })
      .catch((err) => {
        console.warn(`  Studio Core Engine Warning: ${err.message}\n`);
      });
  });
}

startServer();
