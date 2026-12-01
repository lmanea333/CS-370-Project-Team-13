import { watchAuthState } from "../../firebase/auth.js";
import { getUserCalendars } from "../../firebase/calendars.js";
import {
    getCalendarViewers,
    getSharedCalendar,
    grantCalendarAccess,
    revokeCalendarAccess,
    watchCalendarsSharedWith
} from "../../firebase/calendar-sharing.js";

const shareForm = document.getElementById("share-calendar-form");
const ownedSelect = document.getElementById("share-owned-calendar");
const viewerInput = document.getElementById("share-viewer-email");
const viewerList = document.getElementById("share-viewer-list");
const ownerStatus = document.getElementById("share-owner-status");
const calendarFilter = document.getElementById("calendar-filter");
const sharedOptions = document.getElementById("shared-calendar-options");
const shareButton = shareForm.querySelector("button");

let currentUser;
let sharedCalendars = [];
let stopWatchingShares;
// Ignore an old response if the account, share list, or selected calendar has changed.
let shareVersion = 0;
let viewerVersion = 0;

function fillOptions(select, calendars, placeholder) {
    const previous = select.value;
    select.replaceChildren(new Option(placeholder, ""));
    for (const calendar of calendars) {
        select.add(new Option(calendar.name, calendar.id));
    }
    select.value = calendars.some((calendar) => calendar.id === previous) ? previous : "";
    select.disabled = calendars.length === 0;
}

// Only calendars you own go in the sharing form.
function setOwnedCalendars(calendars) {
    fillOptions(ownedSelect, calendars, calendars.length ? "Choose a calendar" : "Create a calendar first");
    shareButton.disabled = ownedSelect.disabled;
    loadViewers();
}

// Reload the viewer list when you pick a different calendar.
async function loadViewers(message = "") {
    const version = ++viewerVersion;
    const calendarId = ownedSelect.value;
    const user = currentUser;
    viewerList.replaceChildren();
    ownerStatus.textContent = message;
    if (!calendarId || !user) return;

    try {
        const viewers = await getCalendarViewers(calendarId, user.uid);
        if (version !== viewerVersion) return;
        for (const viewer of viewers) {
            const item = document.createElement("li");
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "btn-gray";
            remove.textContent = "Remove access";
            remove.setAttribute("aria-label", `Remove access for ${viewer.viewerEmail}`);
            item.append(viewer.viewerEmail, remove);
            viewerList.append(item);

            remove.addEventListener("click", async () => {
                remove.disabled = true;
                try {
                    await revokeCalendarAccess(calendarId, viewer.viewerEmail);
                    if (currentUser === user && ownedSelect.value === calendarId) {
                        await loadViewers("Access removed.");
                    }
                } catch (error) {
                    console.error("Could not remove calendar access:", error);
                    if (version === viewerVersion) {
                        ownerStatus.textContent = "Could not remove access. Try again.";
                        remove.disabled = false;
                    }
                }
            });
        }
        if (!viewers.length && !message) ownerStatus.textContent = "No viewers yet.";
    } catch (error) {
        console.error("Could not load calendar viewers:", error);
        if (version === viewerVersion) ownerStatus.textContent = "Could not load viewers.";
    }
}

function updateSharedOptions(calendars) {
    const previous = calendarFilter.value;
    sharedCalendars = calendars;
    sharedOptions.replaceChildren();
    for (const calendar of calendars) {
        const option = new Option(calendar.name, calendar.id);
        sharedOptions.append(option);
    }
    sharedOptions.hidden = calendars.length === 0;

    // Keep the current selection unless its share was removed. Shared calendars
    // only go in the view dropdown, never in the form for creating events.
    calendarFilter.value = Array.from(calendarFilter.options).some((option) => option.value === previous)
        ? previous : "all";
    window.dispatchEvent(new CustomEvent("timeshift:shared-calendars-loaded", {
        detail: calendars
    }));
}

async function showShares(shares) {
    const version = ++shareVersion;

    // Remove revoked calendars before waiting for any new calendar names to load.
    const stillShared = sharedCalendars.filter((calendar) =>
        shares.some((share) => share.calendarId === calendar.id && share.ownerId === calendar.ownerId)
    );
    if (stillShared.length !== sharedCalendars.length) updateSharedOptions(stillShared);

    // A share can outlive a deleted calendar. Keep the other shares available.
    const results = await Promise.allSettled(shares.map(getSharedCalendar));
    if (version !== shareVersion) return;
    const calendars = results
        .filter((result) => result.status === "fulfilled" && result.value)
        .map((result) => result.value)
        .sort((a, b) => a.name.localeCompare(b.name));
    updateSharedOptions(calendars);
}

// Use the email the viewer signs into TimeShift with.
shareForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const calendarId = ownedSelect.value;
    const user = currentUser;
    const email = viewerInput.value.trim().toLowerCase();
    if (!calendarId || !user) return;
    if (!email.includes(".") || /[:/]/.test(email)) {
        ownerStatus.textContent = "Enter the viewer’s full Google email address.";
        return;
    }
    if (email === user.email?.toLowerCase()) {
        ownerStatus.textContent = "You already own this calendar.";
        return;
    }
    shareButton.disabled = true;
    try {
        await grantCalendarAccess(calendarId, user.uid, email);
        if (currentUser === user && ownedSelect.value === calendarId) {
            viewerInput.value = "";
            await loadViewers("Read-only access granted.");
        }
    } catch (error) {
        console.error("Could not share the calendar:", error);
        if (currentUser === user && ownedSelect.value === calendarId) {
            ownerStatus.textContent = "Could not share the calendar. Check the address and try again.";
        }
    } finally {
        shareButton.disabled = ownedSelect.disabled;
    }
});

ownedSelect.addEventListener("change", () => loadViewers());
// Pick up newly created calendars without a page refresh.
window.addEventListener("timeshift:calendars-loaded", (event) => {
    if (currentUser) setOwnedCalendars(event.detail.calendars);
});

watchAuthState(async (user) => {
    currentUser = user;
    stopWatchingShares?.();
    showShares([]);
    setOwnedCalendars([]);
    if (!user) return;

    if (user.emailVerified && user.email) {
        stopWatchingShares = watchCalendarsSharedWith(user.email.toLowerCase(), showShares, (error) => {
            console.error("Could not load shared calendars:", error);
            if (currentUser === user) showShares([]);
        });
    }
    try {
        const calendars = await getUserCalendars(user.uid);
        if (currentUser === user) setOwnedCalendars(calendars);
    } catch (error) {
        console.error("Could not load calendars for sharing:", error);
        if (currentUser === user) ownerStatus.textContent = "Could not load your calendars.";
    }
});
