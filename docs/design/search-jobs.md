# Search jobs

The search tab follows the student Home's compact native rhythm: a clear search
field, a single red filter control, scrollable category tabs, active filter chips
and the same opportunity card. This replaces the older, larger result cards.
Header controls match Home, including theme and notification access. Results
use 16px side gutters on phones and a 672px content cap on wider displays.

Use existing theme surfaces: light #F8FAFC/#FFFFFF, dark #0F172A/#1E293B,
slate metadata, and Colors.primary red shared with the primary navigation action.
The existing app typography stays in use, with a 23px page title, 16px result
heading and 12–14px controls/body. No decorative hero or added motion competes
with the actual search. Early concepts with another large search hero were cut
because the user prefers compact content and wider cards.

The filter sheet groups daily pay, distance and schedule with plain red icons,
44px controls, explicit selected states, a Reset action and a full-width result
button that previews the current count. Daily rates continue to exclude hourly
roles. Active filters remain individually removable. Exact and approximate
matches retain separate labels, while errors and empty results offer recovery.

Search matching, rate/distance/schedule filtering, live refresh subscriptions,
saved jobs, applications and routes retain their existing behavior. No new
packages or native build changes are required. Verify using synthetic local
fixtures for keyword search, categories, active chip removal, combined filters,
hourly-rate exclusion, empty/reset flow and responsive light/dark layouts.
Browser artifacts are under .release-worktrees/search-review. Native keyboard
and device rendering remain user-device checks because ADB is unavailable.
