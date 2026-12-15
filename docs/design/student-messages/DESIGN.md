# Student Messages

Redesigned with UI/UX Pro Max's minimal inbox guidance and native equivalents of mobile-native's touch, search, and safe-area principles. mobile-native targets web apps; no unrelated global CSS changes were made to the React Native application.

## Layout

A compact header, flat search input, All/Unread filters with factual counts, and an integrated selection toolbar replace the tall stack of controls. Conversation cards become wider inbox rows with circular avatars, compact previews, meaningful verification icons, timestamps, and clear unread indicators. The list stays virtualized. Existing error, reconnect, loading, search, selection, and empty states remain available. The empty inbox links to the existing job search route.

Colors come from messagesTokens (studentMessagesTokens remains a compatibility export). Employer and household now share the same search, swipe row, palette and inbox layout; their empty state links to Applicants. Red fills and icons use Colors.primary, the same token as the bottom Search button. Dark-mode accent text uses the main foreground where normal-size red text would lose contrast. Search input uses 16px text to avoid Safari focus zoom; controls retain native-sized touch targets. The screen matches status-bar and content colors and preserves bottom-tab clearance.

## Swipe deletion

Swipe left to reveal the red Delete button. Pressing it opens the existing Delete for me confirmation. The shared hook accepts a single conversation snapshot, so cancellation leaves normal navigation intact, failures remain selected for retry, incoming messages after confirmation survive, and other participants keep their messages. Selection, deletion concurrency limits, and merged legacy-thread handling remain in the existing transaction helpers.

ReanimatedSwipeable provides direct finger tracking with friction 1, a 44px reveal threshold, a 20px activation offset, no overshoot, and the library's system reduced-motion setting. Only one row remains open; scrolling closes it. Filtering, search, selection mode, busy state, and confirmation reset open rows. Long press, Select controls, and an accessibility Delete action remain available.

## Validation

18 conversation selection/deletion tests cover all three roles, cancellation, filtered selection, failed requests, and newer messages during confirmation. The real swipe/search components were exercised through Metro in headless Chromium at 375px/light and 320px/dark with reduced motion: drag to reveal, Delete, Cancel, filtering, and clearing search. TypeScript, scoped ESLint, and Android Metro bundle compilation were checked. Browser artifacts are in .release-worktrees/student-messages-review.

The user has no ADB-connected device. Native gesture feel, system keyboard interaction, and assistive technology behavior still need confirmation on their phone. No device verification is claimed.
