
class User {
    constructor({
        uid = null,
        displayName = "",
        email = "",
        photoURL = "",
        timeZone = "UTC",
        accountStatus = "active",
        theme = "system",
        defaultCalendarId = "personal",
        lastLoginAt = null,
        createdAt = null,
        updatedAt = null
    } = {}) {
        this.uid = uid;
        this.displayName = displayName;
        this.email = email;
        this.photoURL = photoURL;
        this.timeZone = timeZone;
        this.accountStatus = accountStatus;
        this.theme = theme;
        this.defaultCalendarId = defaultCalendarId;
        this.createdAt = createdAt;
        this.lastLoginAt = lastLoginAt;
        this.updatedAt = updatedAt;
    }

    toFirestore() {
        return {
            displayName: this.displayName,
            email: this.email,
            photoURL: this.photoURL,
            timeZone: this.timeZone,
            accountStatus: this.accountStatus,
            theme: this.theme,
            defaultCalendarId: this.defaultCalendarId,
            createdAt: this.createdAt,
            lastLoginAt: this.lastLoginAt,
            updatedAt: this.updatedAt
        };
    }

    static fromFirestore(document) {
        const data = document.data();

        return new User({
            uid: document.id,
            displayName: data.displayName,
            email: data.email,
            photoURL: data.photoURL,
            timeZone: data.timeZone ?? "UTC",
            accountStatus: data.accountStatus ?? "active",
            theme: data.theme ?? "system",
            defaultCalendarId: data.defaultCalendarId ?? "personal",
            createdAt: data.createdAt ?? null,
            lastLoginAt: data.lastLoginAt ?? null,
            updatedAt: data.updatedAt ?? null
        });
    }
}

export { User };
export default User;
