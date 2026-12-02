# Blog drafts: what to check before each goes live (M26)

**Owner, 2026-12-02:** keep only posts that help someone start using PocketFolio, written in the easiest language,
with plain titles built on the main point: one place for the whole family's mutual funds and shares.

The five posts are in `web/content/blog/`, each with `draft: true`.

**Owner, 2026-12-02:** the drafts look good. They are published after M25b's SEO pass, which tunes their titles,
descriptions and headings to the searches most likely to reach Google and AI search. The pass keeps the plain language
and the facts. The checks below still apply before each goes live.

**To read them in the real page:** `cd web && npm run dev`, then open `http://localhost:5173/blog`. Drafts carry a
"Draft" note.

**To publish one:**
- Set `draft: false`, and set `date` and `updated` to the day it goes live.
- A link to a post that is still a draft shows as plain text until that post is published too.

The first eight drafts (XIRR, overlap, benchmark, FIRE, a parent's investments after a death, and the three statement
explainers) were removed. They are in git history before this change.

## How they were written

- **Rules:** a 41-point checklist for these readers, merged from the writing skills reviewed on 2026-12-02 (see
  below):
  - short sentences, about 10 to 12 words on average;
  - every term explained the first time it appears;
  - numbered steps that use the exact button names;
  - no "AI" phrasing and no dashes.

  Every post passed a word-and-pattern check.
- **Steps:** they match the numbered markers on the screenshots and the app's own labels ("Add asset", "Statement PDF",
  "Has a password? Add it", "Add statement").
- **Facts:** checked on official pages on 2 December 2026, with a Sources list in each post.

## Two things the posts state openly

- **NSDL:** PocketFolio can't yet read a statement issued by NSDL. It reads a CDSL statement, including any NSDL
  accounts listed in it.
  - Someone whose demat is only with NSDL uses their broker's holdings file.
  - This also corrected the blog's call-to-action box, which had said "NSDL". The M25a landing copy had the same
    mistake; a correction note is now in `docs/design/M25_LANDING_SPEC.md`.
- **PAN:** the posts say "you never type a PAN into a form", not "no PAN needed". An NSDL/CDSL statement's password
  is the PAN in capitals.

## Per post: what to check

### 1. `track-family-mutual-funds-one-place`: "Track your whole family's mutual funds and shares in one place"

- **The comparison table:** MF Central, Zerodha Console, Groww, INDmoney, MProfit and Portfolio360. Each row links the
  app's own page, "as of December 2026".
  - **Left out, because their own pages didn't confirm the facts:** Kuvera (cost and coverage) and PowerUp (current
    price).
  - **MF Central:** the cost is "Not stated on its site", because no official page says it's free. Its sign-up steps
    came from text inside its app page, because the FAQ page wouldn't load.
  - **Zerodha:** "No charge" comes from a Zerodha staff reply on its own Z-Connect post.
- **The title has no "free":** PocketFolio is free today but may charge later (FAQ 6), so "free" appears in the text
  as "Free today".

### 2. `download-mutual-fund-statement-cams-kfintech`

- **CAMS "Specific Period":** it's unconfirmed how far back "From Date" goes. The post says to start from the year you
  first invested.
- **Minors' folios:** the post quotes AMFI's rule that they aren't consolidated. It's unconfirmed whether the CAMS and
  KFintech emailed statements leave them out.
- **The KFintech screenshot:** its outlines cross three small labels. Replace it with
  `node scripts/blog-shots/official.mjs kfintech`. Repeat automated visits to KFintech were blocked here.

### 3. `download-cdsl-statement`

- **After "Submit":** the OTP step and "pick the month, download" come from broker help pages, not from CDSL. Nobody
  submitted the form. **Please check both on a real login before publishing.**
- **NSDL ID format:** the "IN" + 6 characters DP ID is confirmed only through search snippets of NSDL's FAQ. The site
  refused automated requests.
- **The CDSL facts:** the BO ID is 16 digits; the password is the PAN in capitals; the statement covers CDSL and NSDL
  accounts. These come from CDSL's own FAQ and PDFs.

### 4. `download-holdings-file-zerodha-groww-dhan`: "How to download your Zerodha, Groww or Dhan holdings statement"

- **Broker steps:** they follow each broker's help pages, which differ from the app's in-form hints:
  - Zerodha: click "XLSX" next to "Download".
  - Groww: "Stocks-Holding statement".
  - Dhan: web.dhan.co → profile → "Journal by Dhan" → "Statement & Reports" → "Holding Summary". The Dhan phone app
    emails the file instead.
  - **Later (app copy, not in M26):** update `HOLDINGS_WHERE` in `web/src/components/statement-upload.tsx` to match,
    and then re-take `broker-upload.png`.
- **Not confirmed on help pages:**
  - Groww's file format (Excel);
  - that Zerodha's and Groww's files include the average buy price (this comes from the owner's own files);
  - Dhan's tradebook path.

### 5. `add-parents-spouse-investments`: "How to add your parents' and spouse's investments in one place"

- **MF Central "Change/Update Email Address":** read from inside MF Central's app page, because the FAQ page wouldn't
  load.

## Images

| Post | Images |
|---|---|
| All five | A cover in the app's style, also the share picture for WhatsApp, LinkedIn and X |
| 1 | "Add asset", the upload form and the family view (PocketFolio, demo data) |
| 2 | The CAMS and KFintech forms (official sites, example values only, nothing submitted) |
| 3 | CDSL's CAS login |
| 4 | PocketFolio's "Broker file" form with its "where to download" list |
| 5 | The family view |

The NSDL and KFintech captcha pictures are visible in the screenshots. Say if you'd like them blurred.

## Writing skill (for the owner)

Six writing skills were reviewed on 2026-12-02 (the review is in the M26 session notes):
- humanizer, stop-slop and ce-noslop;
- Cursor's unslop, simple-english and plain-writing.

The best fit is **github.com/blader/humanizer**:
- MIT licence, one Markdown file;
- no scripts, hooks or network calls;
- reviewed at commit `a32f244`.

It was used only as a list of rules for these posts and was not installed. With the owner's OK, a pinned copy can go
in `.claude/skills/humanizer/SKILL.md` for future posts and the M30 social drafts.
