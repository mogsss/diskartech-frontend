# Registration validation and login

All three registration forms validate touched text/selection fields, retain
required age/mobile/email/password rules, and validate optional middle name and
address only when populated. Ordinary text uses plain-text/length checks without
restricting legitimate Unicode names. The complete form is rechecked at submit.
Phone and server-provided location validation remain authoritative; the UI also
requires a chosen address and finite coordinates before continuing.

Previous step indicators are buttons. Returning keeps the same component and
state; future steps cannot skip validation. Android Back returns one form step.
Submitting blocks navigation and repeated requests. Server 422 errors are attached
to the rejected field/value, send the user to the relevant step, and disappear
after a correction. Network/non-success failures also retain entries and allow
retry. Inputs stay in component memory; passwords are not saved as drafts to disk.
Switching account type still requires its existing discard confirmation.

Validation toasts explicitly say Incomplete fields for missing information and
Check your input for invalid values; they do not use the generic error title.
Input labels and inline error announcements support assistive technology.

Login follows the same logo/Poppins branding and theme tokens, using a compact
form card, plain icons, a red primary action and an outlined Google action.
Safe areas, keyboard navigation, 44px touch targets, remembered-session choice,
forgot password, verification and account-specific redirects remain available.
Only email syntax/required password are checked locally; existing passwords do
not acquire registration complexity requirements. Failed login keeps credentials.

Targeted tests cover registration step/data retention, 422/offline recovery,
Google linking, keyboard behavior, duplicate-submit protection, toast titles,
login validation, rate limits, verification and role redirects. Browser review
uses mocked failed login only; no accounts are created or real credentials sent.
Native keyboard/rendering still require the user's phone because ADB is unavailable.

The Get Started welcome screen now shares the same wordmark, typography, primary
action and Google button. Its solid red hero introduces local jobs/student talent,
with a subtle complete logo close to the right edge. Light/dark theme switching,
saved-account redirects, login, automatic Google login and registration routes
retain their existing behavior. No native settings or dependencies changed.
