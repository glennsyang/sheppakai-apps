// Page loads serialize the owner to the browser, so never select the whole user row.

export const ownerRelation = { columns: { id: true, name: true } } as const;

export const adminOwnerRelation = { columns: { id: true, name: true, email: true } } as const;
