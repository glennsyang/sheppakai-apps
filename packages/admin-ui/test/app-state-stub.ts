// This package's tests can't resolve `$app/state`, which only exists inside a SvelteKit app.
export const page = { url: new URL('https://app.example.com/admin/users') };
