import { createCloudApp } from '../server/cloudApp.js';

// Vercel Serverless Function entrypoint handling all /api/* routes
const app = createCloudApp({ includeCloudFallbacks: true });

export default app;
