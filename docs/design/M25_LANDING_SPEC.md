# M25a: landing page design (approved)

The owner approved this on 2026-11-29, after three rounds on a private design canvas. The canvas has since been deleted
at the owner's request. A local backup is in `temp/design/m25a-landing/` (git-ignored, never committed): `Main.dc.html`
(desktop), `Phone.dc.html` (390 × 844) and `canvas.json`. All names and figures on the boards are made-up demo data.
M25b builds the page from this file and the backup.

It uses design system v2 as it is (plan §13, `docs/design/M24_DESIGN_SPEC.md`): Geist and Geist Mono, gold accent,
glass cards, dark first with the theme toggle. No new colours: the security strip's green is the existing `--gain`.

## 1. Owner's decisions (2026-11-29)

- **Say "wealth", not "investments".** Copy must read as written by a person, not generated (no "Free, and nothing to
  sell you" style slogans).
- **Headline:** "Your whole family's wealth, in one place." This was the board's default of the three "wealth" versions
  of option A. The alternatives were "Your family's wealth, in one private dashboard." and "One place for your whole
  family's wealth."
  **Change (2026-12-03, SEO pass):** now "Track your whole family's wealth in one place." Google India autocomplete
  shows "track all investments in one place" as a common search; the old headline had no search phrase in it.
- **One call to action:** "Get started free" (gold), plus "See a demo family", which scrolls to the demo card. This is
  used in the hero and in the closing section. Google and the email link are offered on `/login`, not on the landing
  page. The header keeps a small "Sign in" link.
- **A security strip right after the hero,** with a green shield and lock.
- **Scroll reveal:** sections appear as the visitor scrolls.
- **The phone is its own layout,** with far fewer boxes. It is not the desktop page squeezed down.
- **FAQ 6:** free today; some features may become paid later, and we'll say which first. robots.txt allows the AI
  crawlers (plan §21.2).

## 2. Sections, in order

| # | Section | Desktop | Phone |
|---|---|---|---|
| 1 | Header | Wordmark; FIRE calculator and Blog links (once live); theme toggle; "Sign in" | Frosted header that stays on top: wordmark, theme toggle, "Sign in" |
| 2 | Hero | H1 and sub on the left. On the right, the demo family card (`glass-hero`): member chips (Everyone, Asha, Vikram, Meera), total, today's change, a value chart, four asset-class tiles with bars, XIRR | H1, sub and the CTAs. Then the demo family with no card around it: chips in a swipe row, big number, full-width chart, a 2 × 2 asset-class grid |
| 3 | Security strip | Glass card. Shield with lock on the left. "Your family's data stays locked to your family" and four green-ticked points in a row. Link to `/security` | Shield beside the heading, then the four points in a 2 × 2 list with no box |
| 4 | How it works | Three glass cards (01–03) | A vertical timeline: gold numbered dots on a line that draws as you scroll |
| 5 | What you'll see | Five feature tiles in a 3 + 2 grid | The same five as swipeable cards; the card in the middle is in full focus |
| 6 | Why not a spreadsheet, or an app everyone joins? | A table: spreadsheet, apps where each person signs up, PocketFolio | One list with a three-way switch (PocketFolio / Spreadsheet / Other apps) |
| 7 | FIRE teaser | Live calculator card (age, expenses, invested, SIP → the age you're free, FIRE number), beside a "Signed in, it uses your real portfolio" card | One card: the result first, as a big gold age, then the sliders. Then the signed-in teaser as a plain sentence and a link |
| 8 | What happens to your data | Six facts in glass cards, two columns | A plain list with gold icons and short lines |
| 9 | A note from the maker | Glass card. **The text is the owner's to write** (placeholder on the boards) | A large quote with a gold quote mark, no box |
| 10 | From the blog | Three post cards (M26's published posts only; never drafts) | The same as swipeable cards |
| 11 | Questions | The 11 FAQs as an accordion | The same |
| 12 | Closing call to action | `glass-hero` band: "See your family's wealth in one place", "Get started free" and "See a demo family" | Open text over a soft gold glow, with the same two actions |
| 13 | Footer | "Not investment advice…", plus links: FIRE calculator, Blog, Privacy, Terms, Security, Contact | The same, stacked |

## 3. Copy

- **Sub (desktop):** "Upload each person's statement from CAMS, KFintech, NSDL or CDSL. You'll see their mutual funds,
  shares, deposits and gold together, valued at today's prices. Nobody else in the family has to install anything."
  The phone uses a shorter version of the same text.
  **Correction (2026-12-02, M26):** statements issued by NSDL aren't read yet (plan §20 lists an NSDL CAS parser as
  later); a CDSL statement is read, including any NSDL accounts listed in it. Until an NSDL parser exists, M25b says
  "from CAMS, KFintech or CDSL, or a file from their broker" instead of "CAMS, KFintech, NSDL or CDSL".
  **Change (2026-12-03, SEO pass):** the sub is now "Upload each person's mutual fund and demat statements, and add
  FDs, PPF and gold. You'll see the whole family's portfolio at today's value, with XIRR, asset allocation, sectors and
  the stocks inside your funds." (phone: "…and add FDs and gold. See the whole family's portfolio with XIRR and asset
  allocation."). It uses the words people search for (mutual fund, demat, FDs, PPF, XIRR, asset allocation), names only
  what the dashboard shows, and drops the registrar names (they stay in How it works, the FAQ and the description).
  "Nobody else has to install anything" went too; the FAQ answers whether family members need an account.
- **Under the hero buttons:** "Sign in with Google or a one-time email link. Nothing to install."
- **Security strip.** Every point is something the code already does; the strip never claims more:
  - AES-256 encryption, with a separate key for each family.
  - Built for the DPDP Act: India's Digital Personal Data Protection Act, 2023 (consent, access and deletion).
  - PDFs deleted after reading; statement passwords are never stored.
  - No one else looks: PocketFolio has no screen or tool to view your portfolio.

  **Deliberately not used:**
  - "RBI compliant": PocketFolio isn't an RBI-regulated entity.
  - "DPDP compliant": the legal review is deferred, so we say "built for".
- **FAQ answers:** as on the boards. Two need checking before launch:
  - 2, the CAS password: M26 rechecks the rules against official sources.
  - 11, minors' folios.
- **Never invent proof points:** no user counts, ratings or quotes until they are real (M23 §4).

## 4. Motion

- **Load:** the hero rises in. Nothing else moves on load except the security strip.
- **Scroll reveal:** CSS scroll-driven animations (`animation-timeline: view()`), with no script.
  - Headings, cards, list rows and FAQ rows fade in, rise about 32 px and come into focus.
  - Siblings follow one after another.
  - Swipe cards on the phone settle into focus as they reach the middle (`view(inline)`).
  - Browsers without view timelines, and visitors who prefer reduced motion, simply see everything.
- **Security strip:** the shield and lock are always drawn. A light runs once around the shield's edge, the open
  shackle clicks shut and the green glow brightens. It plays once, never loops, and is off with reduced motion. On the
  phone it plays as you scroll to it.
- **Speed:** slow and smooth throughout (cubic-bezier(.2,.7,.2,1), 0.5–0.9 s); `.lift` hover on desktop cards.

## 5. For M25b

- Build the page as a normal React page in the app (plan §21.2, "As built"). It is prerendered for signed-out visitors
  on `/`.
- **The demo card and the FIRE teaser are interactive** and run in the browser only. The FIRE teaser reuses M27's
  calculator module and sends nothing.
- **Pick the screenshots and the demo family** from synthetic data only.
- **Check the security strip's wording against the code** again before launch.

## 6. As built (M25b, 2026-12-02)

Built as `web/src/pages/landing.tsx`, with its words in `web/src/lib/landing.ts`. Differences from the boards:
- **The maker's note is left out** (owner, 2026-12-02); section 9 can come back when the owner writes it.
- **10 FAQs:** 11 (minors' folios) is dropped (owner, 2026-12-02). FAQ 1 and 4 no longer name NSDL statements; FAQ 2
  gives the real password rules (CDSL: the first holder's PAN in capitals; CAMS/KFintech: the one set on the form).
- **How it works, step 1:** "CAMS, KFintech or CDSL, or a holdings file from their broker", linking to the CAMS/KFintech
  guide.
- **The demo family's switch is the dashboard's own** (`Segmented`), not the board's pill chips.
- **The FIRE teaser runs M27's calculator** instead of the board's 25× rule, so its footnote states that calculator's
  assumptions (11% before, 8% after, 7% inflation, 10% step-up, to 90). The demo couple's numbers are worked out by
  the same code.
- **The hero text rises without fading** (the demo card still fades in), so the headline counts as the page's
  largest paint.
- **From the blog** uses the blog's own post cards (with covers).
- **Motion, revised with the owner (2026-12-02):** the scroll-scrubbed reveal (§4) lingered half-blurred and blurred an
  opened FAQ row. Now each block fades, rises and sharpens once, in about 0.7 s, when it scrolls into view, one after
  another; the demo chart draws and its bars grow on load; the data icons pop in. Phone swipe cards shrink slightly
  away from the middle instead of dimming (dimmed text failed contrast).
- **The shield** fades in like the rest, then plays its lock once (light around the edge, shackle clicks shut, glow
  brightens) when it comes into view, on desktop and phone alike, instead of being tied to scrolling on phones.
- **The FAQ opens one answer at a time** (owner, 2026-12-02).
- **The hero's background (owner, 2026-12-02: "plain; something smooth, not eye-catching"):** a faint dot grid (the
  `--dots` token) fading out from the middle, and two soft gold glows that drift slowly (about 30 s a sweep, transform
  only), from behind the header to just past the hero. Still with reduced motion. It replaces the phone-only glow.
- **The comparison (owner, 2026-12-02):** PocketFolio is the first column, lit with a soft gold tint, a gold edge and
  the hairline, fading in row by row (on phones, its list sits in the same tinted box and is shown first). "Apps where
  each person signs up" is now "Other apps". Two rows added: "No PAN to type in, no OTP to share" (PocketFolio reads
  the PAN from each statement, D19; MF Central and Groww ask each person for a PAN and an OTP, per the blog's sources)
  and "Works without a demat account" (a CAMS or KFintech statement covers mutual funds; broker apps need an account
  with them). What doesn't work is a red cross (the loss token) beside the green tick.
- **No "See a demo family" button** (owner, 2026-12-02): the hero and the closing section have one button, "Get started
  free". The demo card stays beside the hero.
- **The sliders** are drawn with the tokens (gold fill on a faint track); the browser's own track turned near-black in
  light mode.
