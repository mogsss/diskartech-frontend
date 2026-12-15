# DARA grounded support

The backend derives identity, role and document verification from Sanctum's authenticated user and that user's profile relation. Client names, roles, verification fields and target IDs never select records. `session_user_id` only detects mismatches (409 before a provider call). `GET /api/support/context` supplies the authenticated label and suggestions for student, employer or household.

Explicit identity and verification questions work without the AI provider. For other questions, Gemini selects a topic ID and language from a role-scoped catalogue in backend `app/Services/DaraKnowledge.php`. All visible prose is reviewed guidance or a template populated with authenticated database facts. Generated prose, extra fields, unknown or wrong-role topics, blocked/truncated output, invalid JSON and provider failures cannot become a successful answer. Sources appear below answers.

The catalogue follows actual app navigation and `data/legalPolicies.ts`: external salary payments, separate email/document verification, no guaranteed matches or approval dates, and reports requiring review. Keep it synchronized with those flows. Intent routing can still select the wrong article; this is bounded support, not a guarantee of perfect AI understanding.

DARA currently reads only own-account identity and document-verification flag. It does not inspect live jobs, applications, interviews, contracts, reports, private messages or payments, and performs no mutations. Unsupported questions should receive the honest `unknown` answer. Expanding this scope requires authenticated, owner-scoped readers and tests.

Names, account IDs, tokens, document URLs and private records are not added to Gemini prompts. The authenticated role, topic descriptions, current question and at most six prior user questions are sent. Client model messages are ignored as evidence. Users should avoid putting passwords, OTPs or unnecessary sensitive details in questions.

The client pins each request to its starting token; Axios cancels it if the stored token has changed. Responses must match both token and user ID. Account changes discard old messages. Reset invalidates and aborts pending work, and unmount aborts requests. History excludes the welcome and current question. Missing replies/errors show an inability to verify, not a fabricated acknowledgement.

Validation: `php artisan test --filter=DaraSupportTest` covers authentication, all roles, forged identity/history, stale sessions, verification, missing records, bounded input and provider failures/output. Frontend tests in `test-support-layout.cjs`, `test-session-expiry.cjs` and `test-dara-chathead.cjs` cover reset, unmount, account changes, token pinning, source/history, layout and provider sessions. Browser fixtures cover 375px business/light and 320px household/dark, account labels, suggestions, sources and reset. TypeScript, scoped lint and Android Metro compilation were checked. There is no connected device and no live Gemini accuracy evaluation; provider responses are faked in tests.

Rollout: backend commit `aacf445` is deployed on `main`. The client needs `/support/context`, and chat requests require `session_user_id`. The frontend is released through the Android preview workflow (preview channel and preview environment). Existing Gemini configuration and native runtime configuration are preserved.
