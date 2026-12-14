# Event-driven updates without data polling

## Conditional reconnect and foreground refresh

Opening a screen still loads its data normally. Live resource events refresh the
relevant records immediately. Returning to an open app screen or reconnecting now
checks opaque change versions first; unchanged topics do not refetch the full data.
The shared handler covers student, employer and household screens, announcement feeds
and interview availability. In-flight version checks are shared and old-session
responses are discarded. There is no recurring interval for these checks.

Admin pages also check versions on initial subscription, reconnect and tab return
instead of reloading unconditionally. Real topic changes still refresh the page;
form edits and open dialogs continue to defer reload with the existing Refresh action.
The baseline is captured before the controller reads records, covering changes during
page rendering. The live-page script URL is versioned so existing browsers get the fix.

Versions are stored in the existing Laravel cache, not used as copies of job/profile
data. Mobile versions are scoped to the signed-in user's private topics, with the
student job feed and announcements shared only as opaque invalidation markers.
Versions are recorded before broadcasting; reconnect can recover failed delivery.
If the version endpoint is unsupported/disabled during rollout, the app retains a
bounded one-time reconciliation. A failed admin check never forces a page reload.
No migration or native build change is needed. Prior rollback points: frontend
`a6c9ab3`, backend `ce06603`.


The app refreshes API-backed screens on resource events, initial/focused entry,
WebSocket subscription/reconnect, foreground, or manual refresh. The shared
`startApplicationRefresh` helper no longer installs safety, fallback, or legacy
intervals, including when the feature is disabled. The old interval options were
removed from call sites. Local clocks/countdowns are retained; they do not fetch data.

Notification session synchronization now follows navigation and foreground instead
of checking AsyncStorage every two seconds. Chat and notification Firestore snapshot
listeners remain in place. Notification API summaries refresh independently of those
listeners, avoiding duplicate subscriptions on resource events.

The server also invalidates participant profiles and application details on review
changes, emits saved-job changes, and reconciles bulk account-deletion changes after
commit. Hirer profile edits invalidate public job labels and map pins after commit.

Admin list/dashboard pages listen for jobs, users, verification, applications, reviews,
and reports on the existing private admin channel. An event reloads the current URL
and filters with scroll restoration. The initial subscription never reloads the page,
preventing a reconnect loop. Typed forms, focused inputs, open dialogs and submissions
are protected: pending updates show a Refresh action instead. Announcement history,
report notifications and Firebase message listeners keep their existing live behavior.

There is no timed API fallback during a socket outage. Last loaded data remains visible;
reconnect/foreground/manual refresh reconciles it. A failed broadcast with an otherwise
healthy socket is recovered on the next relevant event or explicit refresh. Reverb and
`APPLICATION_REALTIME_ENABLED=true` must be deployed for live event delivery.

Validation: frontend event/session/interview/notification/job/profile regressions,
TypeScript and lint; backend events/rollback/authorization/deletion/location/interview/
announcement regressions; admin reconnect and form-protection tests; real API/Reverb
integration including 25 concurrent clients, reconnect and transport failure.

Rollback: frontend parent `4e326a9`, backend parent `2814346`; revert this conversion's
commits together if the previous fallback behavior is needed. No database migration or
new native dependency is introduced.

<details>
<summary>Previous trial notes (superseded by the behavior above)</summary>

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

</details>
