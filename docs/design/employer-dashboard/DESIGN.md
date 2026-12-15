# Employer and household dashboard direction

## Brief

DiskarTech connects student job seekers with local businesses and households. The dashboard should help a hirer post an opening, review applicants, and check listing status. Existing preferences: compact content, wider cards, vivid brand red matching app navigation, icons without tinted containers, useful light/dark themes, and no new fonts or native dependencies.

## Design plan

Palette: brand red #D32F2F, canvas #F8FAFC, surface #FFFFFF, ink #0F172A, secondary text #526176, success #15803D. Dark variants use the app's slate surfaces, #A8B5C8 secondary text, #22C55E success, and the same red fills with white labels; red text is lightened only where normal text needs contrast.

Typeface: existing Poppins. Identity 24/32, section titles 17/25, primary body 14/22, metadata 12/18. Values use tabular numerals. Touch controls remain at least 48px.

Layout: left-aligned, with 12px page gutters and a 720px content cap. A short identity block leads into compact Post/Applicants actions. One integrated strip replaces the four separate statistic tiles. A pending-review callout is the visual focus when applications need attention. Recent applicants and posted listings use flat rows inside wide cards. Messages and verification remain reachable through quiet shortcuts.

    Dashboard               theme / notifications
    Greeting and hirer name [verified icon]
    [ Post an opening ]     [ Applicants ]
    [ Listings | Applicants | Hired ]
    [ Pending applications to review             > ]
    [ Messages ]            [ Verification ]
    Recent applicants                    View all
    [ applicant rows with real status labels    ]
    Posted openings                      View all
    [ job rows with pay, status and applicants   ]

## Review against the brief

The initial skill search returned a marketing landing pattern and purple marketplace palette. A focused product search provides recruitment guidance; the final app design follows the existing red identity and native control patterns. A large promotional post-job hero and four identical metric cards repeat content without helping hiring decisions. Replace them with compact actions, an integrated count strip, and one meaningful pending-review callout. Do not add ornamental numbering, chart data, growth percentages, or decorative entrance animation.

Posting verification gates, job detail modal, notification/realtime refresh, pull-to-refresh, applicant navigation, and role-specific routes remain in the existing handlers. Empty, error, loading, rejected-verification, and long-name states must remain reviewable.
## Implemented and checked

The dashboard uses the real current weekday/date formatted in Philippine time beside the greeting. This date is shown on the dashboard only. Business and household labels, verification gates, listing details, notification/resource refresh, cached fallback and retry behavior are preserved.

Validation: 5 actual Expo browser scenarios (business light, household dark/320px, unverified business, empty household landscape, and failed dashboard request), plus role-resolution, shared keyboard/save, resource realtime, job quota and subscription tests. Browser tests intercept synthetic API fixtures and do not publish jobs or write account data. TypeScript and Android Metro bundle compilation pass. The shared edit screen retains its pre-existing effect-dependency lint warning.
