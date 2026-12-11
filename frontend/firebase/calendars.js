import {
    addDoc, 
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

// Create a reference to the calendars collection in firestore
//this reference is reused when creating a loading calendars
const calendarRef = collection(db, "calendars");

// Return the new document ID so the event form can select this calendar.
export async function createCalendar(calendarData) {
    //Add the info supplied by the calendar form
    //Firestore automatically creates the document id
    const newCalendar = await addDoc(calendarRef, {
        ...calendarData,

        //Use firebase server timestamps so the time does not depend on whether the user's computer clock is correct
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    });

    //Return the new document id so the event form can immediately select the calendar or save the id inside a new event
    return newCalendar.id;
}

// The main calendar picker lists calendars the current user owns. Shared calendars are loaded separately.
export async function getUserCalendars(userId) {
    //Only request calendars where ownerId matches the signed in user
    //calendars shared with this user are loaded separately
    const userCalendarsQuery = query(
        calendarRef,
        where("ownerId", "==", userId)
    );

    // Keep each document ID with its fields so calendar choices can save the right ID.
    const results = await getDocs(userCalendarsQuery);

    //Firestore keeps each doc id separate from its stored fields
    //add the id to every calendar so the calendar picker and event form know which calendar the user selected
    return results.docs.map((calendar) => {
        return {
            id: calendar.id,
            ...calendar.data()
        };
    });
}

// Apply the changed fields without replacing the rest of the calendar.
export function updateCalendar(calendarId, changes) {
    //Use the calendar id to find the correct document in firestore
    const calendar = doc(db, "calendars", calendarId);


    //The spread operator applies only the fields supplied in changes
    //Other saved calendar fields are left alone
    return updateDoc(calendar, {
        ...changes,
        updatedAt: serverTimestamp()
    });
}

// This deletes the calendar document, not its events.
export function removeCalendar(calendarId) {
    //Find the aclendar using the document id
    const calendar = doc(db, "calendars", calendarId);

    //This only deletes the calendar document itself
    //it does not automatically delete its events or sharing records
    return deleteDoc(calendar);
}
