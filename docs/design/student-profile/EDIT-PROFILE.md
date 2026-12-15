# Student edit profile

Uses the student profile's red palette with four compact cards: Personal details, Education, Contact, and Location. Numbered section headers replace decorative header icons. Each card uses a 20px radius, 16px internal padding, and a thin semantic border. Page gutters are 12px with a 720px maximum width. Input text is 14px, labels 13px, and section headings 16px; controls retain at least 50px height and multiline fields can grow.

A fixed action tray matches the cards: neutral Cancel, red Save changes with an arrow, 52px minimum targets, safe bottom padding, and loading/disabled states. The tray sits below the keyboard-aware scroll area so it does not cover fields.

Student-specific styling is opt-in on shared ProfileField controls. Employer/household forms retain their existing appearance and keyboard behavior. Name validation, course/year/location pickers, read-only email, save payload, caching, toast feedback, and back navigation use the existing implementation.

Validation: existing edit-profile keyboard/save tests for all three roles; TypeScript; scoped lint (one pre-existing loadProfileData effect-dependency warning); Android Metro bundle; actual Expo browser checks with intercepted synthetic data across light/dark, 320/375px, empty profile, and landscape. Final action tray receives additional light/dark checks. Browser artifacts live in `.release-worktrees/student-edit-profile-review/`. Browser tests do not establish native keyboard or screen reader behavior; existing behavioral tests exercise keyboard navigation and scroll measurements.
