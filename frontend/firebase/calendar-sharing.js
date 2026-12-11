import {
    collection,
    deleteDoc,
    doc,
    getDocFromServer,
    getDocsFromServer,
    onSnapshot,
    query,
    setDoc,
    where
} from "firebase/firestore";
import { db } from "./config.js";

// Store calendar-sharing perms in their own Firestore collectioin
//These docs connect a calendar owner, calendar, and viewer email
const shares = collection(db, "calendarShares");

// A calendar can only have one share per email address.
function shareRef(calendarId, email) {
    //Combing calendar id and email gives each share a predictable id
    //this also prevents the same calendar from being shared with the same email more than once
    return doc(shares, `${calendarId}:${email}`);
}

// Saving the share gives access; it does not send an invitation email.
export function grantCalendarAccess(calendarId, ownerId, viewerEmail) {
    //Saving this document gives the viewer access through firestore
    
    //setDoc replaces the existing share if this calendar and email combination was already saved
    return setDoc(shareRef(calendarId, viewerEmail), {
        calendarId, ownerId, viewerEmail
    });
}

//Remove an account's permission to view a calendar
export function revokeCalendarAccess(calendarId, viewerEmail) {
    //The same calendar id and email are used to locate the original share
    //Deleting this doc removes the calendar from the viewer's shared list
    return deleteDoc(shareRef(calendarId, viewerEmail));
}

//Load the accounts that currently have access to a calendar
export async function getCalendarViewers(calendarId, ownerId) {
    //Check both the calendar and owner ids so another user's share records are not accidentally included in the results
    const results = await getDocsFromServer(query(
        shares,
        where("ownerId", "==", ownerId),
        where("calendarId", "==", calendarId)
    ));

    //The doc id is not needed here because the share can be found again using its calendar id and viewer email
    return results.docs.map((share) => share.data());
}

// Watch for new shares or removals while the Calendar page is open
export function watchCalendarsSharedWith(email, onChange, onError) {
    //onSnapshot keeps listening when the calendar page is open
    // The callback runs when a share is added changed or removed
    return onSnapshot(
        query(shares, where("viewerEmail", "==", email)),
        { includeMetadataChanges: true },
        (results) => {
            // Don't keep showing an old share if the server can't confirm it.
            onChange(results.metadata.fromCache ? [] : results.docs.map((share) => share.data()));
        },
        //send firestore listener errors back to the page that started the listener
        onError
    );
}

//load the calendar connected to a share document
export async function getSharedCalendar(share) {
    //request the newest calendar info directly from the server
    const result = await getDocFromServer(doc(db, "calendars", share.calendarId));
    
    //The calendar may have been deleted after it was shared
    if (!result.exists()) return null;
    const calendar = result.data();

    return calendar.ownerId === share.ownerId ? { ...calendar, id: result.id } : null;
}

//Load the events belonging to a calendar that was shared with the user
export async function getSharedCalendarEvents(calendar) {
    // Query one calendar's events, not all the calendar owner's events.
    const results = await getDocsFromServer(query(
        collection(db, "events"),
        where("calendarId", "==", calendar.id),
        where("createdBy", "==", calendar.ownerId)
    ));

    //Some events also need their separate repetition document
    //promise.all waits for those extra firestore requests before returning
    return Promise.all(results.docs.map(async (result) => {
        const event = { ...result.data(), id: result.id };
        // The repeat settings live in a separate document.
        if (event.repetitionId) {
            const repeat = await getDocFromServer(doc(db, "repetitions", event.repetitionId));
            
            //Only add the repeat info if the document still exists
            if (repeat.exists()) {
                event.repeat = repeat.data().frequency;
                event.repeatCount = repeat.data().occurrenceCount;
            }
        }
        return event;
    }));
}
