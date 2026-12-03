/**
 * Backend Enterprise Branding Configuration
 * 
 * Provides brand-neutral, enterprise-level terminology for API responses,
 * error payloads, and server logs.
 */

export const BACKEND_BRANDING = {
  appName: process.env.BRAND_APP_NAME || "VirtuStudio Enterprise",
  appShortName: process.env.BRAND_SHORT_NAME || "VirtuStudio",
  companyName: process.env.BRAND_COMPANY_NAME || "VirtuStudio Technologies",
  version: "2.1.0-enterprise",
  
  engines: {
    coreGpu: "Studio Core Engine (Dedicated Local GPU)",
    coreGpuHighPrecision: "Studio Core Engine (Dedicated High-Precision GPU)",
    coreGpuUpscaled: (mult: number) => `Studio Core Engine + Ultra-HD Precision Upscaler (${mult}x)`,
    standaloneUpscale: (mult: number) => `Ultra-HD Neural Precision Upscaler (${mult}x)`,
    videoEngine: "Cinematic Runway Video Engine (Dedicated Studio GPU)",
    cloudApi: "Enterprise Cloud Intelligence API"
  },

  models: [
    "Fashion Synthesis Engine (v2.1 High-Precision)",
    "Ultra-HD Neural Precision Upscaler (Multi-Tiled 8K)",
    "Cinematic Runway Video Engine (Cinematic 14B)",
    "Rapid Concept Studio Engine (Base Pipeline)"
  ]
};
