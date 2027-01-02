// Runs before the app is loaded. `start-app.ts` sets MONGO_URI to an empty database of its own.
const secret = 'only-for-tests-only-for-tests-only-for-tests';
Object.assign(process.env, {
  NODE_ENV: 'test',
  ENVIRONMENT: 'development',
  MONGO_URI: 'mongodb://127.0.0.1:1/never-used',
  VIDAR_SECRET: secret,
  ODIN_KEY: `odin-${secret}`,
  SERVER_URL: 'http://localhost:3000',
  CLIENT_URL: 'http://localhost:5173',
  JOBS_API_KEY: 'only-for-tests-jobs',
  CLOUDINARY_CLOUD_NAME: 'made-up',
  CLOUDINARY_API_KEY: 'made-up',
  CLOUDINARY_API_SECRET: 'made-up',
  // Never send a real email, message or event from a test.
  HEIMDALL_API_KEY: '',
  BIFROST_API_KEY: '',
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
});
