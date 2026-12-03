/**
 * Centralized Enterprise White-Label Branding System
 * 
 * Allows complete rebranding and white-labeling for multiple enterprise clients
 * and commercial B2B partners without modifying core platform code.
 */

export interface BrandConfig {
  appName: string;
  appShortName: string;
  appVersion: string;
  companyName: string;
  tagline: string;
  description: string;
  supportEmail: string;
  websiteUrl: string;
  copyrightText: string;
  
  // Custom theme colors
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
  };
  
  // Assets & Logos
  logo: {
    url?: string;
    alt: string;
    symbolText: string;
  };
  
  // Enterprise Engine & Pipeline Terminology (Brand-Neutral B2B Names)
  engines: {
    coreWorkflow: string;
    coreWorkflowShort: string;
    cloudService: string;
    cloudServiceShort: string;
    modelGenerator: string;
    modelGeneratorBadge: string;
    photoshootEngine: string;
    poseEngine: string;
    videoEngine: string;
    videoEngineBadge: string;
    upscaler: string;
    upscalerShort: string;
    drapeMeshEngine: string;
    gpuAccelerator: string;
  };

  // User-facing messaging & headers
  messages: {
    welcomeTitle: string;
    welcomeSubtitle: string;
    loginTitle: string;
    signupTitle: string;
    pricingTitle: string;
    pricingSubtitle: string;
    footerNotice: string;
  };
}

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : ({} as Record<string, string>);

export const BRANDING: BrandConfig = {
  appName: env.VITE_BRAND_APP_NAME || "VirtuStudio Enterprise",
  appShortName: env.VITE_BRAND_SHORT_NAME || "VirtuStudio",
  appVersion: env.VITE_BRAND_VERSION || "2.1.0",
  companyName: env.VITE_BRAND_COMPANY_NAME || "VirtuStudio Technologies",
  tagline: env.VITE_BRAND_TAGLINE || "Enterprise AI Fashion & Virtual Photoshoot Studio",
  description: "Enterprise B2B generative fashion platform for autonomous model synthesis, high-fashion catalog photoshoots, adaptive pose generation, and cinematic runway video production.",
  supportEmail: env.VITE_BRAND_SUPPORT_EMAIL || "enterprise@virtustudio.ai",
  websiteUrl: env.VITE_BRAND_WEBSITE_URL || "#",
  copyrightText: `© ${new Date().getFullYear()} VirtuStudio Technologies. All rights reserved.`,

  colors: {
    primary: "#0a0a0a",
    secondary: "#525252",
    accent: "#10b981",
    background: "#ffffff"
  },

  logo: {
    alt: "VirtuStudio Logo",
    symbolText: "VS"
  },

  engines: {
    coreWorkflow: "Studio Core Engine (Dedicated Local GPU)",
    coreWorkflowShort: "Studio Core",
    cloudService: "Enterprise Cloud Intelligence API",
    cloudServiceShort: "Cloud API",
    modelGenerator: "High-Precision Fashion Synthesis Engine",
    modelGeneratorBadge: "Synthesis",
    photoshootEngine: "Virtual Photoshoot & Fit Engine",
    poseEngine: "Adaptive Fashion Pose Engine",
    videoEngine: "Cinematic Runway Video Engine",
    videoEngineBadge: "Runway HD",
    upscaler: "Ultra-HD Neural Precision Upscaler",
    upscalerShort: "Neural Upscaler",
    drapeMeshEngine: "3D Garment Drape & Topology Engine",
    gpuAccelerator: "Dedicated Enterprise GPU Accelerator"
  },

  messages: {
    welcomeTitle: "Welcome to VirtuStudio",
    welcomeSubtitle: "Enterprise B2B Generative Fashion & Catalog Suite",
    loginTitle: "Sign in to VirtuStudio Enterprise",
    signupTitle: "Create Your Brand Workspace",
    pricingTitle: "Enterprise Studio Licensing",
    pricingSubtitle: "Scalable commercial plans for fashion brands, studios, and retailers.",
    footerNotice: "Enterprise B2B Fashion Platform • Proprietary Studio Rendering Pipeline"
  }
};

export default BRANDING;
