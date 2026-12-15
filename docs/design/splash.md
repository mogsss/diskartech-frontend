# App introduction

Use a single official red logo without an app-icon tile or repeated decoration,
Poppins Bold wordmark and short description of students/local work. The splash
uses the active app theme's background, text and system-bar contrast. The main
brand remains fully opaque throughout in a plain native View. A small native activity indicator denotes
startup rather than simulating percentage progress. Compact landscape/small-height
layouts reduce the logo and title and keep footer text inside safe areas.

The visibility interval starts after both native layout and logo loading finish.
Saved-session routing resolves in parallel with 1.2 seconds of readable branding.
Reduced motion hides the spinner while keeping the same visible interval.
The index stack screen uses no entrance transition; unmount clears the timer and blocks late navigation.
There is no exit fade or decorative looping motion. Startup destinations and
consent handling stay intact. This changes the in-app introduction; native splash
configuration and assets remain unchanged, so no new native build is required.

Routing tests cover account roles, signed-out/onboarding behavior, corrupt storage,
readiness, reduced motion and unmount. The actual-startup browser check runs
unmodified timers, measures visible brand duration and confirms arrival at the
student Home with normal and reduced motion. Earlier held-timer screenshots
only document appearance and are not evidence of startup visibility. Device motion remains
unverified without ADB; the user's phone is the final rendering check.
