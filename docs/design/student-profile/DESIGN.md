# Student profile

Rebuilt as a profile hub using UI/UX Pro Max's Minimalism & Swiss Style guidance, adapted to the existing React Native app and DiskarTech red identity. The search's landing-page pattern and blue palette were not applied to this native profile.

## Composition

An open identity header replaces the enclosing identity card: editable circular portrait, actual rating and review count, verification status, prominent name, school/location, and one filled Edit profile action. Status remains factual, including rejected and unverified accounts.

Three local tabs organize the screen. Overview contains availability, skills, and full student information in open sections with dividers. Documents contains the resume, school ID, COR/COE, upload status, and verification feedback. Account contains verification, settings, help, about, and the confirmed logout flow. Switching tabs exposes selected semantics without routing away or resetting profile data.

Availability stays first in Overview so links from Job Details still lead to the schedule editor. Detailed weekly hours expand on demand. Student details are visible directly; long values can expand. Skills keep the five-skill limit and add/remove actions. Document uploads retain authorized URL refresh, AI review messaging, loading locks, and verified-document replacement restrictions.

## Visual and interaction system

20px page gutters, 640px maximum content width, 24px section spacing, 26px name, 23px panel headings, 17px section headings, 15px body, and 13px supporting text. Semantic profile tokens provide separate accent text and filled-button colors for light and dark themes. Interactive targets have at least 48px height; text can wrap and grow. No new entrance animations or native dependencies.

## Verification

TypeScript, scoped ESLint, existing schedule/profile behavior tests, and Android Metro bundle compilation. Browser checks use the actual Expo route with intercepted synthetic data for verified, rejected/long, empty, and landscape profiles. They exercise all three tabs, verified document restrictions, rejected feedback, schedule editing, skill entry, and logout cancellation. Screenshots and the test report are in `.release-worktrees/student-profile-pro-max-review/` outside the app. Browser coverage does not establish native VoiceOver/TalkBack behavior or device Dynamic Type performance.
