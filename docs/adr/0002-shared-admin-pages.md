# One Admin area for all four apps, in its own package

Budget, Invest, Meal Planner and Synapse show the same Admin area: one header, one set of tabs and
the same pages, from the workspace package `@sheppakai/admin-ui`. Before this, each app had its own
copy of pages that do the same job on the same tables, and the copies drifted: Synapse and Meal
Planner sent the whole user record to the browser with every API log entry, while Budget and Invest
sent only a name and email. The server actions behind these pages were already shared.

The pages moved one at a time: API logs, then API keys, then Users.

## What is shared and what stays per app

- **Shared:** the header, the tabs, the Users, API keys and API logs pages and their loads, and the
  basic UI components they need (table, form fields, menus, dialog). Budget and Invest's layout, with
  a page per section, is the standard.
- **Per app:** thin route files, the admin check (`assertAdmin`), database access, the logger, the
  subtitle, the API scopes and whether a key may never expire, what happens to a removed user's data,
  and pages only that app has, shown as extra tabs: Archived goals and Deleted customers (Budget),
  Settings (Invest), Archived Members (Synapse).
- **Look:** colours, fonts and corner sizes come from each app's theme, through the theme names all
  four define. The tabs are underlined text because Invest and Synapse's design rules exclude pill
  shapes.

## Considered Options

- **Put it in `@sheppakai/shared`**: that package is plain TypeScript checked with `tsc`. Styled
  components need `svelte-check`, a Svelte test setup and a Tailwind scan in every app, which its
  server modules don't.
- **Import an app's own UI components**: a workspace package can't import from an app, and passing
  every button and menu in as props would leave most of the code in the apps. The package carries
  small copies instead.
- **Keep separate copies**: rejected, as every change and fix has to be made four times.

## Consequences

- A change to the package runs every app's checks and deploys all four apps.
- Each app's `app.css` needs an `@source` line for the package. Without it the pages render with
  missing styles and no error.
- The package can only use theme names that all four apps define.
- The Admin area looks the same everywhere, so it no longer follows each app's own page style, such
  as Synapse's pen-marked titles or Meal Planner's magnet buttons.
- Synapse's `/admin?tab=…` links redirect to the matching page, and Meal Planner's Users page moved
  from `/admin` to `/admin/users`.
