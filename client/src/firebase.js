import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';

// Firebase is only used for "Continue with Google". These values are public by design;
// production builds pass their own via VITE_FIREBASE_* build args (see docs/DEPLOY_GCP.md).
const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyBk8h9Gh_IEBv1IGkViAltv8fnTVkj272g',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'blog-348b3.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'blog-348b3',
  appId: env.VITE_FIREBASE_APP_ID || '1:159399322730:web:fa30b610c3788861ddd613',
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
};

const app = initializeApp(firebaseConfig);

if (firebaseConfig.measurementId) {
  isSupported().then((ok) => ok && getAnalytics(app)).catch(() => {});
}

export { app };
