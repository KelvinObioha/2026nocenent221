// Firebase Configuration and Initialization Module
// Import the SDKs you need from the SDKs you want to use
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  updateDoc, 
  deleteDoc,
  onSnapshot,
  increment,
  runTransaction,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { 
  getStorage, 
  ref, 
  uploadBytes, 
  getDownloadURL 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

// TODO: Replace the following placeholders with your actual Firebase project credentials.
// To get these details:
// 1. Go to the Firebase Console: https://console.firebase.google.com/
// 2. Select your project (or create a new one).
// 3. Click the gear icon (Project settings) next to "Project Overview" in the left sidebar.
// 4. Scroll down to the "Your apps" section. If you haven't added a web app yet, click the Web icon (</>) to register one.
// 5. Copy the configuration object provided under "SDK setup and configuration" -> "Config".
const firebaseConfig = {
  apiKey: "YOUR_API_KEY_PLACEHOLDER",
  authDomain: "YOUR_PROJECT_ID_PLACEHOLDER.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID_PLACEHOLDER",
  storageBucket: "YOUR_PROJECT_ID_PLACEHOLDER.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID_PLACEHOLDER",
  appId: "YOUR_APP_ID_PLACEHOLDER"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

// Expose Firestore, Storage, and utility functions to window object for access by other modules
window.firebaseConfigured = firebaseConfig.apiKey !== "YOUR_API_KEY_PLACEHOLDER";
window.db = db;
window.storage = storage;

// Firestore database operations helper mapping
window.dbHelpers = {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
  deleteDoc,
  onSnapshot,
  increment,
  runTransaction,
  writeBatch
};

// Storage helper mapping
window.storageHelpers = {
  ref,
  uploadBytes,
  getDownloadURL
};

console.log("Firebase initialized successfully with configuration placeholders.");
