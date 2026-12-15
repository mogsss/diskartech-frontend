# Student identity and availability

Use the actual bottom Search button's Colors.primary for the calling card, Edit profile, Availability heading and Edit/Add actions. Calling-card content is real photo/name, inline verification icon, school, email/location, then reviews below a divider. There is no Student label, New here, fabricated ID or badge claim. Name and icon flow in the same Text so wrapping cannot leave the icon at the far right. The original profile handlers/data remain intact. Edit profile sits outside the card.

The card uses a quiet white-tinted watermark from assets/images/diskartech-watermark.png, derived earlier from the official icon. It is decorative, hidden from accessibility, and does not cover controls. The original icon is unchanged. Avatar's additional style props are optional and retain existing defaults for other screens.

Your availability retains the existing day/hour validation and saves exact slots. Student mode gets a compact header, actual hours/days summary, PH-time label, wider day rows, clear selected switches, readable presets, outlined red Cancel and red Save. Job mode keeps its existing presentation. Explicit accessible names and checked/expanded states work in the browser as well as native accessibility props.

Checks: existing weekly-schedule tests cover saving, overnight ranges, class gaps, copying, cancellation, pending input and duplicate-save locks. Browser fixtures cover card light/dark/empty/longer text and student availability at 375/light and 320/dark, exact-hours controls and cancellation without API writes. Native phone interaction is not verified because no device is connected.
