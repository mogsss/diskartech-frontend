# App introduction

Use a single official red logo without an app-icon tile or repeated decoration,
Poppins Bold wordmark and short description of students/local work. The splash
uses the active app theme's background, text and system-bar contrast. The main
brand remains fully opaque throughout; the 240ms Reanimated CSS entrance only
moves it 8px and scales it from 0.97. A small native activity indicator denotes
startup rather than simulating percentage progress. Compact landscape/small-height
layouts reduce the logo and title and keep footer text inside safe areas.

Saved-session routing starts in parallel with the short entrance. Reduced motion
skips that delay and motion; unmount clears the timer and blocks late navigation.
There is no exit fade or decorative looping motion. Startup destinations and
consent handling stay intact. This changes the in-app introduction; native splash
configuration and assets remain unchanged, so no new native build is required.

Routing tests cover account roles, signed-out/onboarding behavior, corrupt storage,
reduced motion and unmount. Browser visuals hold only the navigation timer in the
fixture to inspect light/dark, 320px width and landscape. Device motion remains
unverified without ADB; the user's phone is the final rendering check.
