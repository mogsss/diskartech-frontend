# Admin announcements

The backend saves announcements and publishes Reverb invalidations. The mobile client
shares its existing Pusher connection and authorizes `private-announcements` using Sanctum.
The notification feed and unread badge include the latest 100 stored announcements for
students, employers, and households. Tap an announcement for its full message. Existing
account read/dismissal actions work on announcement IDs without deleting the global record.

`utils/announcements.ts` shares one feed subscription among mounted consumers. It fetches
on entry, matching events, reconnection, foreground, and manual retry. No recurring API
polling is used for announcements. Backgrounding releases the subscription; stale account
responses are discarded. API errors retain the last successful feed and show a retry action.

Push registration now also calls the authenticated `/push-devices` backend endpoint.
Turning device alerts off or logging out removes the registration. The backend sends
device alerts through Expo; foreground receipt uses the existing notification handler and
announcement taps route to `/notifications`. Socket messages only refresh saved content,
so they do not duplicate an Expo device alert.

Deploy the backend migration and queue worker before publishing the mobile update.
No native package or app configuration was added, so this change is suitable for a
compatible preview OTA update. Old builds do not load the new announcement feed until
updated. Remote device delivery still needs a valid push-enabled installation and OS
permission; use two actual test accounts after the update to verify phone behavior.

Checks: TypeScript, targeted ESLint, Android export, announcement feed lifecycle tests,
notification read/delete/badge and preference tests, shared socket tests, and disposable
Laravel + Apache + Reverb integration. Tests never publish to production users.
