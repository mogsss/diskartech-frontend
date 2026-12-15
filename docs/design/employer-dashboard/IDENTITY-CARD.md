# Profile identity as a business card

Use the transparent hollow-centre red watermark variant in assets/images/diskartech-watermark.png, derived from the official icon. Original assets remain intact; see WATERMARK-PROMPT.md for the edit prompt and mode.

Direction: a light/slate card with a complete 1.5px red outline, a large subtle right-hand logo (240px, right -28px, 10% dark / 7% light opacity), a quiet Business/Household label, editable portrait, real name with verification icon, optional contact person, email, phone and factual review summary. No separate logo tile or wordmark. Keep Edit profile outside the card and preserve other sections and handlers.

Use the existing Poppins font, 20px card name, 12px supporting type, 16px card padding, and generous tap targets. Do not force a physical-card aspect ratio: long names and larger system text must increase its height. No invented membership IDs, decorative QR codes, balances, ratings, dates, or credential claims. Test business/household, light/dark, verified/unverified, and small-screen layouts.

Validation: all 7 existing hirer role/cache tests pass. TypeScript and scoped ESLint pass. Browser review covers business light, household dark at 320px, a long business name/contact person at 320px, and landscape. Android Metro bundle compiles with the existing logo asset. No new native dependency or build is needed. Artifacts are under .release-worktrees/hirer-business-card-review.
