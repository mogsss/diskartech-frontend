# All applicants

Standalone list aligned with the employer/household dashboard. It has a safe-area header, named search with a 48px Clear action, horizontally scrollable counted status filters, and wide applicant cards with readable name, opening, school, status and application navigation. Current date is not shown here.

A FlatList replaces the full ScrollView map so long applicant lists remain virtualized. Search handles names and positions with trimmed, case-insensitive matching. Status matching normalizes saved values, includes shortlisted/completed/terminated applications, and combines with search. Job-specific lists retain their route title and scoped API endpoint. Network failures show Retry instead of an empty applicant claim; failed background refreshes retain the current rows.

Browser checks cover search/filter combinations, clearing filters, application navigation, empty/error states, business/light, household/dark at 320px, and job-scoped household landscape. Screenshots and scripts are under .release-worktrees/employer-applicants-review.
