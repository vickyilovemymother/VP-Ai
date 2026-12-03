import { createCloudApp } from '../server/cloudApp';

// Vercel Serverless Function entrypoint handling all /api/* routes
const app = createCloudApp({ includeCloudFallbacks: true });

export default app;
