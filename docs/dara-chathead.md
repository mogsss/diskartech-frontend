# DARA support chathead

The root layout mounts `DaraSupportProvider` inside the startup consent and safe-area
providers. Signed-in student, employer, and household screens share the existing
`SupportAiModal`. Help Center and About open the same instance, retaining the current
conversation while navigating. A new login/session remounts the modal so another account
does not inherit its conversation. No new AI endpoint or native dependency is introduced.

The DARA launcher shows only a 44px red robot icon, with an invisible 72px touch target.
It has no background, label, outline, or shadow. It starts at the right edge above the floating navigation. It can be
dragged within the safe area and snaps to the nearest edge on release. Dragging does not
open support. Its position is retained across screen changes, with bounds adjusted after
resizing. After five seconds without bubble interaction, opacity animates to 40%; touching
it restores 100%. Idle timers and listeners are cleaned up when hidden or unmounted.

The head is hidden on authentication, onboarding, splash, video-call screens, before
startup consent, while the app is backgrounded, while a keyboard is visible, and while
DARA is open. It uses a small interactive bubble in a box-none overlay so other screen
controls remain usable. Existing native modals appear above it.

Validation: gesture/idle/lifecycle tests, route and session isolation tests, existing
startup-consent/report checks, TypeScript, targeted ESLint, and Android export. Phone
testing should cover drag versus tap, side docking, idle fade, keyboard dismissal, tab
navigation, and opening DARA from both its bubble and the existing support buttons.

The position and opacity animations intentionally use the JS driver together. A native
opacity animation on the same Animated.View promotes its style graph, including the
position nodes. A subsequent JS docking spring then throws in React Native. The gesture
regression fixture models this promotion so fade, repeated drag/release, and cancellation
checks catch this failure before publication. An Android device check is still required
to confirm behavior on the user's installed app.

The chat opens as a borderless full-screen overlay in the existing app window. This avoids
Android native-dialog navigation-bar scrims that can show as a white bottom strip despite
the app's dark theme. Android hardware Back and the Close button dismiss the chat.
Safe-area padding keeps the
header and composer clear of system controls. Bottom spacing matches `app/chat.tsx`:
keyboard space is reserved at the root while typing, and only the composer applies
`max(bottomInset, 12)` when the keyboard is hidden. The outer safe-area wrapper handles
left/right edges only. There is no second keyboard-avoidance wrapper or bottom inset.
