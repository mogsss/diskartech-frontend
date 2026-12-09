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
