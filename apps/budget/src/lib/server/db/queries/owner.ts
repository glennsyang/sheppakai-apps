// Records carry their owner as `user`. Page loads serialize that row to the browser, so the
// queries select only the owner columns a page needs instead of the whole user row (email,
// role, ban fields, timestamps). `/api/v1` responses also pass through `withPublicUsers`
// (`#lib/server/api/public-user.js`) as a second layer.

/** Owner columns for ordinary pages: enough to say who a record belongs to. */
export const ownerRelation = { columns: { id: true, name: true } } as const;

/** Owner columns for admin pages that also show the owner's email. */
export const adminOwnerRelation = { columns: { id: true, name: true, email: true } } as const;
