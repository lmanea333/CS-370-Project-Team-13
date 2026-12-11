import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    onSnapshot,
    query,
    serverTimestamp,
    updateDoc,
    where
} from "firebase/firestore";

import { db } from "./config.js";
import Reminder from "../models/Reminder.js";

//Create a reference to the reminders collection in firestore
const remindersCollection = collection(db, "reminders");

// Only load reminders for this account so edits never touch another user's reminders
export async function getUserReminders(userId) {
    //Only request reminders where userId matches the signed in user
    const remindersQuery = query(
        remindersCollection,
        where("userId", "==", userId)
    );

    //wait for firestore to finish running the query
    const results = await getDocs(remindersQuery);

    return results.docs.map((reminder) => 
        Reminder.fromFirestore(reminder)
);
}

// Keep the reminder bell up to date while the page is open.
// Returns a function that stops watching.
export function watchUserReminders(userId, onChange, onError) {
    const remindersQuery = query(
        remindersCollection,
        where("userId", "==", userId)
    );

    return onSnapshot(remindersQuery, (results) => {
        onChange(results.docs.map((reminder) => ({ ...reminder.data(), id: reminder.id })));
    }, onError);
}

// The reminder bell uses this to save a dismissal so the alert stays gone after reloading.
export function updateReminder(reminderId, changes) {
    //Use the reminder id to find the correct document in firestore
    const reminderRef = doc(db, "reminders", reminderId);

    //apply only the fields included in changes, leaving the rest of the reminder alone
    return updateDoc(reminderRef, {
        ...changes,
        updatedAt: serverTimestamp()
    });
}

// Mark a reminder as shown so it stays dismissed after reloading.
export function dismissReminder(reminderId) {
    return updateReminder(reminderId, {
        status: "sent",
        sentAt: serverTimestamp()
    });
}

// Delete the reminder document rather than updating its status.
export function removeReminder(reminderId) {
    const reminderRef = doc(db, "reminders", reminderId);
    
    //delete the doc instead of changing its status or display on error if Firestore cant complete
    return deleteDoc(reminderRef);
}
