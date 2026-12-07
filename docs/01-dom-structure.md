# Frontend page and DOM structure

The React entry point is `apps/web/src/main.tsx`. `App.tsx` owns the router/shell, authentication gates, role-sensitive navigation and theme selection. UI gates are not a substitute for the API's current-account authorization.

```text
Application shell
├── Header / brand / theme selection / mobile navigation and sign-out
├── Sidebar navigation (desktop)
│   ├── Member: Live board, Explore spaces, My bookings
│   ├── Staff: staff booking access and arrival-token entry
│   └── Administrator: Locations, Resources, People & roles
├── Main route content
│   ├── /login, /register: story panel + labelled authentication form
│   ├── /board: page heading, live/stale indicator, summary cards
│   │   └── location/type/amenity filters, resource grid, pagination, last-sync text
│   ├── /spaces: future-interval search and resource cards
│   ├── /spaces/:id: resource detail and reservation form
│   ├── /bookings: role-scoped booking list
│   ├── /bookings/:id: detail, member cancellation/QR and staff checkout controls
│   ├── /staff: staff booking overview
│   ├── /staff/check-in: manual token form and verification result
│   └── /admin/locations, /admin/resources, /admin/users: management forms and lists
└── Footer
```

Feature ownership follows [team roles](team-roles.md). Staff arrival input lives in `features/staff/CheckIn.tsx`; staff checkout is part of the shared booking detail in `features/bookings/Bookings.tsx`. Resource amenities are comma-separated labels in the resource form, not independent database records.

The member board and future browser have distinct route identities. Same-query refresh failures retain an explicitly stale snapshot; distant reservation boundaries use a bounded timer. Authentication is memory-only; reload requires signing in again. The team's theme controls and responsive styling are retained.

[Real desktop/tablet/mobile captures](verification.md#browser-evidence) show the synthetic demo venue on the real Supabase-backed runtime, not UI mockups.
