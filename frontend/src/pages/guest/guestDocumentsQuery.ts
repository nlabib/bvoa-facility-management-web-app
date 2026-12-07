/** Shared by the Documents tab and the profile photo, so an upload refreshes both. */
export const guestDocumentsQueryKey = (guestId: number) => ["guests", guestId, "documents"];
