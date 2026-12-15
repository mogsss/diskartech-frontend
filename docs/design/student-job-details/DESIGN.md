# Student Job Details

Current direction: shadcn skill only, adapted to existing Expo/React Native components.

The alternative uses shadcn's detail-page composition: compact header, one summary card spanning the job title through View directions, plain supporting sections, and a persistent action footer. Keep red primary actions and green verification badges.

## Visual rules

- 20px page and summary-row padding, 28px title-panel padding, 24px between supporting sections, and 8px within groups. The opening summary uses a 44px employer avatar and a 52px directions action.
- The opening summary extends 12px beyond the body alignment on each side, leaving 8px screen margins. Supporting sections retain the 20px page alignment.
- Consistent 12px card radius and 10px control radius; use fine borders without decorative shadows.
- 28px role title, 24px rate, 14px employer/action text and 13px metadata in the opening summary. Supporting sections retain 14px headings, 13px body/actions, and 12px supporting text.
- Semantic colors come from the existing theme. Light/dark mode remains user-controlled.
- Summary order: prominent neutral-foreground title and a small red-tinted category badge; separate employer identity and factual verification; a compact salary row; then the workplace panel. The entire summary uses the neutral card surface in both themes, with inset dividers and aligned content. Solid red is reserved for the primary Apply action.
- Place View directions directly below the address on a muted button surface. Prefer a complete workplace coordinate pair, then a complete employer/household pair, then the actual address. Never substitute a placeholder location. Open Google Maps directions and report launch failures through the existing toast.
- The opening summary is a card: title, category, employer, pay, workplace address, and View directions share one outline. Work schedule is a second card with a status panel above its hours. About the role, Skills needed, and Requirements remain plain sections with dividers. Long content remains collapsible.
- Match status has an icon, bold title, explanation, and semantic tint: green for full, amber for partial, red for conflict, neutral for unknown. Show only valid API percentages. Review availability opens Profile. The API provides aggregate coverage, not exact uncovered time ranges; never invent day/hour conflicts.
- Primary Apply is filled red; Message and header actions use outline treatment. Icons stay small and consistent.

## Components and tokens

`constants/jobDetailsTokens.ts` extends the shared Student Home scale. `JobDetailsHero` owns the title panel and factual summary. `DetailSection` supplies reading sections. `DetailDisclosure` and `ExpandableDetailText` handle progressive disclosure. They measure real text and support explicit expanded state and reduced motion.

Descriptions preview four lines; addresses preview two. Skills preview four entries, requirements three, and schedules three slots. A schedule-warning review forces all required work hours open and shows saved availability.

## Behavior

Keep existing bookmark, report, share, chat, verification gate, duplicate-submit prevention, and explicit schedule-warning acknowledgement. Job content loads independently of account status. Requests have a 15-second timeout, cancellation, and Retry. Apply and Save wait for their respective status checks.

Visual review uses the real Expo web route with synthetic intercepted API responses, never a real account. Artifacts: `.release-worktrees/job-details-shadcn-alternative/`. Native rendering and animation feel need observation on the phone; web checks do not establish native performance.
