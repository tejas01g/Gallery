// ─── firebaseConfig.js ───
// Replace the values below with your actual Firebase project credentials
// from https://console.firebase.google.com → Project Settings → Your apps → SDK setup

import { initializeApp } from '@react-native-firebase/app';

const firebaseConfig = {
  apiKey: 'AIzaSyAxDHFl0xqsjOlJS3zvfo5IdmU-o6AGYp0',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'nap-works',
  storageBucket: 'nap-works.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: '1:1057458990183:android:c6f979f51a69573fbdb8c2',
};

// Initialize Firebase — only call once at app entry point (e.g., App.js)
// import firebaseConfig from './firebaseConfig';
// const app = initializeApp(firebaseConfig);

export default firebaseConfig;

// ─── HOW TO INSTALL ───
// npm install @react-native-firebase/app @react-native-firebase/storage @react-native-firebase/firestore
// npx pod-install   ← iOS only
//
// For Android: place google-services.json in android/app/
// For iOS: place GoogleService-Info.plist in ios/<YourAppName>/