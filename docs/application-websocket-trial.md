# Application and hiring WebSocket trial

Scope: student applications, student application details, accepted-job screen, hirer
applicants list, and hirer applicant details. Other polling, Firebase chat/notifications,
and video calls retain their existing implementations.

This preview rollout enables the trial unless `EXPO_PUBLIC_APPLICATION_REALTIME_ENABLED=false`.
The app discovers public connection settings from the authenticated `/realtime/config`
backend endpoint. Explicit `EXPO_PUBLIC_REVERB_APP_KEY`, `EXPO_PUBLIC_REVERB_HOST`,
`EXPO_PUBLIC_REVERB_PORT`, `EXPO_PUBLIC_REVERB_TLS`, and `EXPO_PUBLIC_REVERB_PATH` can override
this for local testing. `EXPO_PUBLIC_BACKEND_URL` can point a development client at a local API.
No Reverb server secret belongs in the frontend or EAS public environment.

Matching private events reload existing authorized API endpoints. Reconnect refreshes missed
changes. Connected screens retain a 60-second safety refresh for reviews and other records
outside application model events. Disconnected screens refresh every 15 seconds. Disabled
trials retain the old 2.5/3-second intervals. Backgrounding stops the connection and timer;
foregrounding refreshes and reconnects. Event bursts coalesce without overlapping requests.
Login changes discard old events. Each focused screen closes its connection on cleanup.

Run locally:

```powershell
node scripts/test-application-realtime.cjs
node scripts/test-applicant-details.cjs
node scripts/test-hire-dates.cjs
node scripts/test-application-realtime-wire.cjs
node node_modules/typescript/bin/tsc --noEmit
```

The wire test expects the sibling backend-websocket-trial worktree and XAMPP Apache at
C:/xampp/apache/bin/httpd.exe (override TRIAL_APACHE_BIN if necessary). It runs only disposable
fixtures, not production data. It stops its servers after the test. Android export was also
verified. These checks do not establish real-phone UI behavior or server capacity.

Preview testing after publication: restart the installed compatible preview app to download
and apply the OTA update. Keep a student Applications screen open while a household or
employer changes that student's application from another session. Check immediate status
refresh, then test reconnecting after temporarily disabling networking. A status change alone
does not prove WebSocket delivery because polling remains a fallback; confirm the private
channel subscription in server/client diagnostics or the wire test as well.

Local development testing requires a development client, a reachable local API/Reverb, and
separate test backend/Firebase data. The normal hiring screens also send Firestore writes,
so the disposable wire-test account IDs must not be used against production Firebase.

See the backend docs/application-websocket-trial.md for Apache routing, startup flags,
credential defaults, and rollback details.


## Second conversion round

This round extends the first-stage release. Its rollback points are frontend `8d9d1ea`
and backend `e881ae4`. Revert this round's commit in each repository to return to those
behaviors without rewriting shared branch history.

All 15 original API polling locations now call the centralized refresh helper (five were
converted in the first release; ten in this round). The five local timers remain. Connected
screens refresh on relevant events with a 60-second reconciliation fallback. Disconnected
screens use 15 seconds. Active interview availability/calls use a 15-second connected safety
check and 5-second disconnected fallback, preserving prompt server-side access reconciliation.
The local one-second interview clock remains and all join/hire actions are still server-checked.
Setting EXPO_PUBLIC_APPLICATION_REALTIME_ENABLED=false restores legacy per-screen intervals.

Focused screens share one Pusher connection per authenticated session. Students also join
a signed private job-feed channel on that same connection; hirers do not join the student
feed. Job updates invalidate the feed and owner views. Student/employer/household/user model
changes send profile invalidations only to the owner. Conditional AI-analysis query updates
and avatar query updates explicitly publish because they bypass model observers. All events
are sent after transactions commit where model observers are involved. Feed payloads contain
only topic names, not draft fields, user IDs, or listing IDs. Query-builder writes added here
are outside transactions or publish only after the conditional write succeeds.

Local verification completed:
- 84 frontend regression/unit tests across 7 scripts: shared hub, reconnect, identity change,
  topic filtering, profile uploads, verification, household roles, bookmarks, hiring, interview gates.
- 106 backend tests / 1,040 assertions: private channels, resources, job moderation, verification,
  subscriptions, hiring dates, weekly schedules, and interview permissions.
- Actual local Apache + Reverb + Laravel HTTP integration, with disposable SQLite data:
  job/profile notifications, participant privacy, outage behavior, reconnect, and hiring for both roles.
- 25 additional simultaneous clients received a private profile change in 878 ms including
  the fixture process/database write. This is a small local delivery test, NOT a production capacity claim.
- TypeScript check and the Android production export both passed.

The first admin-test attempt lacked a local application encryption key; rerunning with a
fresh temporary test key passed. The integration runner now waits for the Reverb listener
instead of using a fixed startup sleep, resolving a startup race observed during tests.
No production credentials or data were used, and the test runner closes its servers.

Real-phone UI testing and a production-scale capacity test remain pending. After release,
verify Expo runtime compatibility and backend reachability before testing the updated screens.
