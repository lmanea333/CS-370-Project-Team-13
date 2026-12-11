import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    query,
    serverTimestamp,
    updateDoc,
    where
} from "firebase/firestore";

import { db } from "./config.js";

// Create a reference to the repetitions collection
// The repetition settings are stored separately from the main event
const repetitionsCollection = collection(db, "repetitions");

// Firestore stores the settings for a repeating series separately from the event itself
export async function getEventRepetitions(eventId) {
    // Find the repeat settings by the saved event ID, not by a date shown on the calendar
    const repetitionsQuery = query(
        repetitionsCollection,
        where("eventId", "==", eventId)
    );

    // Wait for Firestore to return every repetition record that matches the event id
    const results = await getDocs(repetitionsQuery);

    // Firestore keeps the document id separate from the saved fields
    //Add the id to the returned obj so it can be updated or deleted later
    return results.docs.map((repetition) => ({
        id: repetition.id,
        ...repetition.data()
    }));
}

// Change the schedule fields on the existing repeat record.
export function updateRepetition(repetitionId, changes) {
    const repetitionRef = doc(db, "repetitions", repetitionId);

    //Only replace the fields supplied in changes
    //updatedAt keeps track of when the repetition settings were last changed
    return updateDoc(repetitionRef, {
        ...changes,
        updatedAt: serverTimestamp()
    });
}
// Remove the repetition settings connected to a repeating event
export function removeRepetition(repetitionId) {
    const repetitionRef = doc(db, "repetitions", repetitionId);
    // Get a reference to the repetition document that needs to be removed
    return deleteDoc(repetitionRef);
}
