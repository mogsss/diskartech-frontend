# Nearby uses the saved profile location

Student Home Nearby now calls GET `/student/nearby-jobs`, which uses the saved
student profile coordinates. Tapping Nearby or pulling to refresh does not request
phone location or send GPS coordinates. Update the profile location to change the
Nearby origin. A missing profile location shows an instruction to add one.

The phone-location hook and backend POST support remain available for the previous
trial; Home no longer uses them. Native location support remains needed by map pickers.

<details>
<summary>Previous phone-location trial (no longer used by Home)</summary>

# Nearby phone-location trial

Local branch: `trial/nearby-gps` in both existing frontend-websocket-trial and
backend-websocket-trial worktrees. The rollout targets frontend preview and backend main.
Rollback points before this feature: frontend b1bdf47 and backend 29f3589.

## User flow

The student Home page does not request location on mount, ordinary refresh, or WebSocket
events. The first explicit tap on Nearby requests foreground location access when the OS
allows asking. If it was already granted (for example, from the map picker), the OS will
not show another prompt. A granted request performs one balanced-accuracy position lookup,
with a 15-second app timeout. It never starts a location watcher or background service.

Nearby explains whether it uses the latest phone location check or the saved profile.
The student can update the phone location, use the saved profile instead, or open settings
when permission is blocked. After returning from settings, tap Use phone location again.
Denied permission, disabled location services, invalid fixes, and timeouts fall back to the
saved profile. The normal nearby empty state explains when no saved location is available.

Coordinates are held in memory for the current Home screen and sent in the authenticated
POST `/api/student/nearby-jobs` body. They are not appended to the request URL, logged by
the frontend, written to AsyncStorage, or saved to the student database row. The original
GET route continues using the saved profile. The backend validates both coordinates and
retains the existing active-job filter, distance order, and 3 km radius. Zero latitude or
longitude is valid. In-flight results for a previous origin are discarded so a late saved
address response cannot replace current-phone results.

## Verification

- `node scripts/test-nearby-location.cjs`: 8 tests passed.
- `node scripts/test-home-bookmark-toast.cjs`: 5 tests passed, including phone POST requests
  and rejecting a late profile-origin response.
- `php vendor/phpunit/phpunit/phpunit --filter 'NearbyLocationTest|JobMatchingTest|WeeklyScheduleTest'`:
  37 tests passed, 249 assertions. This includes coordinate validation, no profile mutation,
  missing saved locations, zero coordinates, authentication, and nearby distance filtering.
- TypeScript check and the Android production export both passed.

Expo Location and Android foreground location permissions are already present, so this
trial changes no native dependencies or app config. Actual permission-dialog and GPS behavior
on a physical phone still needs a user check after rollout.


## Follow-up: automatic prompts, no persistent buttons

Removed the phone-location, profile-location, and settings controls from the Nearby header.
Tapping Nearby or pulling to refresh is now the explicit trigger to recheck location.
Automatic API/WebSocket refreshes still do not request permissions or read the GPS.

If permission can be requested, use the normal foreground OS prompt. If it is permanently
blocked, show an app alert with Not now / Open settings. Returning from that Settings visit
quietly rechecks access and reloads Nearby if a location becomes available, without a popup
loop. If Android location services are off, request the native enable-network-provider dialog;
acceptance continues the lookup, and cancellation retains the profile-location fallback.
Other platforms offer a Settings alert rather than calling the Android-only API.

The backend and native app configuration are unchanged in this follow-up. No new native
permissions are added, and the registered profile address is still never overwritten.

Verification: 13 hook tests and 6 Home tests passed (19 total), including both Android dialog
outcomes, permanent denial, settings return/retry, no popup loops, no persistent controls,
repeated Nearby taps, pull-to-refresh, stale responses, and the existing bookmark behavior.
TypeScript and the Android production export both passed. Actual phone dialogs still
require a device check. The rollback point for this frontend-only follow-up is 45d0007.

</details>
