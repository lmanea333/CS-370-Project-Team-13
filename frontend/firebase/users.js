import {
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from "firebase/firestore";

import { db } from "./config.js";
import User from "../models/User.js";

//Use the Firebase account ID so each sign-in updates the same profile document
export async function saveUserProfile(user) {
    //Use the firebase authentication uid as the firestore document id
    //this makes every sign in update the same profile instead of making duplicates
    const userRef = doc(db, "users", user.uid);
    //check whether this acc already has a TimeShift profile saved in firestore
    const profile = await getDoc(userRef);

    //Copy the current profile info supplied by google
    const userData = {
        displayName: user.displayName ?? "",
        email: user.email ?? "",
        photoURL: user.photoURL ?? "",

        //update this value every time the account signs in
        lastLoginAt: serverTimestamp()
    };

    // Only set defaults on the first sign-in. Otherwise we would overwrite the person's saved settings.
  if (!profile.exists()) {
    const userModel = new User({
        uid: user.uid,
        displayName: userData.displayName,
        email: userData.email,
        photoURL: userData.photoURL,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        theme: "system",
        defaultCalendarId: "personal",
        accountStatus: "active",
        createdAt: serverTimestamp(),
        lastLoginAt: userData.lastLoginAt,
        updatedAt: serverTimestamp()
    });

    Object.assign(userData, userModel.toFirestore());
}

    //Save the google profile info and the last sign-in time, but don't overwrite any existing preferences
    return setDoc(
        userRef,
        userData,
        // Keep existing preferences when we update the Google profile or last sign-in time
        {
            merge: true
        }
    );
}

// Load a timeshift user profile using the Firebase Authentication uid
export async function getUserProfile(userId) {
    //user doc id is same as signed in user uid
    const profile = await getDoc(
        doc(db, "users", userId)
    );

    //a profile maynot exist yet if the user's first sign-in did not complete successfully or if the user was deleted from firestore
    if (!profile.exists()) {
        return null;
    }

    return User.fromFirestore(profile);
}

//Save the preferences selected on the Settings page
export function updateUserSettings(userId, settings) {
    //Find the profile belonging to the signed in user
    const userRef = doc(db, "users", userId);

    //only update the settings fields and the time of the update
    return setDoc(
        userRef,
        {
            timeZone: settings.timeZone,
            theme: settings.theme,
            defaultCalendarId: settings.defaultCalendarId,
            updatedAt: serverTimestamp()
        },
        //Merge the settings so the display name and other profile fields stay intact.
        { 
            merge: true 
        }
    );
}
