import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const env = import.meta.env ?? {}
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  appId: env.VITE_FIREBASE_APP_ID,
}
export const authorizedUid = env.VITE_FIREBASE_AUTHORIZED_UID
export const configured = Boolean(authorizedUid && Object.values(config).every(Boolean))
const app = configured ? initializeApp(config) : null
export const auth = app && getAuth(app)
export const db = app && getFirestore(app)
export const storage = app && getStorage(app)
