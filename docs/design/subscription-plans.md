# Subscription plans

The plan screen uses compact current-plan and quota information, comparable
Basic/Premium cards with explicit radio selection, a two-option duration control
and a fixed checkout summary. Use the app's existing surface/text tokens and
Colors.primary red, with plain icons, 16px phone gutters and 44px minimum controls.
Keep the test-checkout notice visible. Show actual server prices, quota and expiry;
annual savings are the server's monthly price times twelve minus its annual price,
and appear only when positive. No promotional popularity badges or assumed savings.

Payment hooks, trusted checkout URLs, pending-cycle locks, payment verification,
one-time renewal behavior and Basic-plan navigation retain their existing behavior.
Choosing Basic does not cancel already-paid Premium time. No checkout is opened
during browser review: API responses and automatic pending-payment checks use
isolated fixtures. Existing subscription/quota tests and TypeScript/scoped lint
cover the change; browser fixtures cover Basic, active Premium and pending states,
light/dark modes, plan/duration selection and current-price summaries.

Dashboard headers for business and household accounts now share the student
DiskarTechWordmark: the official red logo replaces D, followed by red Poppins Bold
iskarTech at 20px. One component keeps the existing student header identical.
Native device rendering remains a user-device check because ADB is unavailable.
