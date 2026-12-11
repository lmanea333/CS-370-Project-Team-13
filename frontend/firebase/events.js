import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    onSnapshot,
    query,
    serverTimestamp,
    Timestamp,
    updateDoc,
    writeBatch,
    where
} from "firebase/firestore";

import { db } from "./config.js";
import { getUserReminders } from "./reminders.js";
import Reminder from "../models/Reminder.js";
import Repetition from "../models/Repetition.js";
import Event from "../models/Event.js";


//This will create a refernece to the events collection, it doesn't load any events yet
const eventsCollection = collection(db, "events");

async function createEvent(eventData, options = {}) {
    const eventRef = doc(eventsCollection);
    // Save the event, its repeat settings, and its reminder together so the app can't save only part of an event
    const batch = writeBatch(db);
    // Use the values passed through options or use defaults
    const repetition = options.repetition ?? "none";
    const reminderMinutes = options.reminderMinutes ?? null;
    let repetitionId = null;

    // Give the repeat settings their own ID so the event can point to them
    if (repetition !== "none") {
        //create a new repetition doc w/ an automatically generated id
        const repetitionRef = doc(
            collection(db, "repetitions")
        );
        // Save the id so it can be stored inside the event
        repetitionId = repetitionRef.id;

        //Create a Repetition model containing the repeat settings for this event
        const repetitionModel= new Repetition({
            eventId: eventRef.id,
            frequency: repetition,
            interval: 1,
            daysOfWeek: [],
            endType: options.repeatCount ? "count" : "never",
            endDate: null,
            occurrenceCount: options.repeatCount ?? null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
        batch.set(repetitionRef, repetitionModel.toFirestore());
    }

    // Save the event with that repeat ID, or with null for a one-time event
    batch.set(eventRef, {
        ...eventData,
        repetitionId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    });

    // Work backward from the event's start time to find when the in-app reminder should appear
    if (reminderMinutes !== null) {
        const reminderRef = doc(
            collection(db, "reminders")
        );

        //startAt may be a normal JS data or a Firebase Timestampp
        //Convert to a date so its time can be used in the calculation
        const startDate = eventData.startAt instanceof Date
            ? eventData.startAt
            : eventData.startAt.toDate();

        //Subtract the selected num of minutes from the event start time
        const scheduledDate = new Date(
            startDate.getTime() - reminderMinutes * 60 * 1000
        );

        //Create a Reminder model using the event and calculated reminder time
        const reminderModel= new Reminder({
            eventId: eventRef.id,
            occurrenceId: null,
            userId: eventData.createdBy,
            minutesBefore: reminderMinutes,
            deliveryMethod: "in-app",
            status: "pending",
            scheduledFor: Timestamp.fromDate(scheduledDate),
            sentAt: null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
        batch.set(reminderRef, reminderModel.toFirestore());
    }

    //if one write fails, the batch prevents the others from being saved alone
    await batch.commit();
    //return the new id so the app knows which event was created
    return eventRef.id;
}

// Load events created by this account. The shared-calendar view loads its events separately.
async function getUserEvents(userId) {
    const eventsQuery = query(
        eventsCollection,
        where("createdBy", "==", userId)
    );

    const results = await getDocs(eventsQuery);

    return results.docs.map((event) => 
        Event.fromFirestore(event)
);
}

// Keep the user's events up to date while the page is open (used by the reminder bell).
// Returns a function that stops watching.
function watchUserEvents(userId, onChange, onError) {
    const eventsQuery = query(
        eventsCollection,
        where("createdBy", "==", userId)
    );

    return onSnapshot(eventsQuery, (results) => {
        onChange(results.docs.map((event) => ({ ...event.data(), id: event.id })));
    }, onError);
}

async function updateEvent(eventId, changes) {
    // Find the existing event document and update only the fields supplied in changes
    // the updatedAt val records when the most recent edit was saved
    const eventRef = doc(db, "events", eventId);

    await updateDoc(eventRef, {
        ...changes,
        updatedAt: serverTimestamp()
    });
}

async function removeEvent(eventId) {
    // Delete only the event document with this id
    // Related repetition and reminder records are handled by the deleteEventAndExtras() func
    const eventRef = doc(db, "events", eventId);

    await deleteDoc(eventRef);
}

// Update the saved event. Its repeat dates will be generated again from the new settings
async function editEvent(eventId, changes, options = {}) {
    const eventRef = doc(db, "events", eventId);
    //use a batch because editing may change the event, repetition, and reminder
    const batch = writeBatch(db);
    const repetition = options.repetition ?? "none";
    const reminderMinutes = options.reminderMinutes ?? null;
    let repetitionId = null;

    // Replace the old schedule when the series is edited. Turning repeats off leaves no schedule
    if (options.oldRepetitionId) {
        batch.delete(doc(db, "repetitions", options.oldRepetitionId));
    }
    //Create a replacement repetition record if the event still repeats
    if (repetition !== "none") {
        const repetitionRef = doc(collection(db, "repetitions"));
        repetitionId = repetitionRef.id;

        const repetitionModel = new Repetition({
            eventId: eventId,
            frequency: repetition,
            interval: 1,
            daysOfWeek: [],
            endType: options.repeatCount ? "count" : "never",
            endDate: null,
            occurrenceCount: options.repeatCount ?? null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
        batch.set(repetitionRef, repetitionModel.toFirestore());
    }

    //Update the event with the changed form values and new repetition id
    batch.update(eventRef, {
        ...changes,
        repetitionId,
        updatedAt: serverTimestamp()
    });

    // Replace old reminders because the saved start time or reminder setting may have changed
    const reminders = await getUserReminders(options.userId);
    reminders
        .filter((reminder) => reminder.eventId === eventId)
        .forEach((reminder) => {
            batch.delete(doc(db, "reminders", reminder.id));
        });

    // If reminders are still enabled, schedule a new alert from the updated start time
    if (reminderMinutes !== null) {
        const reminderRef = doc(collection(db, "reminders"));
        const startDate = changes.startAt instanceof Date
            ? changes.startAt
            : changes.startAt.toDate();
        
        //Calculate the new time when the reminder should appear
        const scheduledDate = new Date(
            startDate.getTime() - reminderMinutes * 60 * 1000
        );

        const reminderModel= new Reminder({
            eventId: eventId,
            occurrenceId: null,
            userId: options.userId,
            minutesBefore: reminderMinutes,
            deliveryMethod: "in-app",
            status: "pending",
            scheduledFor: Timestamp.fromDate(scheduledDate),
            sentAt: null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
        batch.set(reminderRef, reminderModel.toFirestore());
    }
    //Save all parts of the edited event together
    await batch.commit();
}

// Delete the event and its related records together so old reminders don't hang around
async function deleteEventAndExtras(event, userId) {
    //Use a batch so the event and its related records are deleted together
    const batch = writeBatch(db);

    //Delete the repetition record if this was a repeating event
    if (event.repetitionId) {
        batch.delete(doc(db, "repetitions", event.repetitionId));
    }

    //Load to user's reminders and find the ones that belong to this event
    const reminders = await getUserReminders(userId);
    reminders
        .filter((reminder) => reminder.eventId === event.id)
        .forEach((reminder) => {
            batch.delete(doc(db, "reminders", reminder.id));
        });

    //Delete the main event after its related records have been added to the batch
    batch.delete(doc(db, "events", event.id));

    // Commit every deletion as one operation
    await batch.commit();
}

export {
    createEvent,
    getUserEvents,
    watchUserEvents,
    updateEvent,
    removeEvent,
    editEvent,
    deleteEventAndExtras
};
