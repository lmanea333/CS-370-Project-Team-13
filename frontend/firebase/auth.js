import {
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "firebase/auth";

import { auth } from "./config.js";

//Create the Google sign in provider used by Firebase Authentication
const googleProvider = new GoogleAuthProvider();

//Open Google's account selection popup and begin the sign in process
export function signInWithGoogle() {
    //Return the firebase promise so the login page can wait for the result and display an error if the popup is closed or sign in fails
    return signInWithPopup(auth, googleProvider);
}

//Sign the current user out of Firebase authentication
export function logOut() {
    return signOut(auth);
}

//Watch for changes to the users auth status
export function watchAuthState(callback) {
    return onAuthStateChanged(auth, callback);
}