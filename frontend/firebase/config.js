import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";


// These settings identify the Firebase project used by TimeShift.
// Firebase web configuration is included in the frontend so the browser knows which Firebase project and services it should connect to.
const firebaseConfig = {
  apiKey: "AIzaSyCwU4urnfQZnAUf0I8qBgKLlL-I9k1lhCo",
  authDomain: "timeshift-team13.firebaseapp.com",
  projectId: "timeshift-team13",
  storageBucket: "timeshift-team13.firebasestorage.app",
  messagingSenderId: "434103323473",
  appId: "1:434103323473:web:34f9d8a03d48324e236170"
};

  // Initialize Firebase and its services using the TimeShift project settings
const app = initializeApp(firebaseConfig);

//Create and export the Firebase Authentication service
export const auth = getAuth(app);
//Create and export the Cloud Firestore database service
export const db = getFirestore(app);