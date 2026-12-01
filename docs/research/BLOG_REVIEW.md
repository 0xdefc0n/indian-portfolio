# Blog drafts: what to check before each goes live (M26)

All 8 posts are in `web/content/blog/` with `draft: true`. Each goes live only after the owner's OK.

- **To read one in the real page:** `cd web && npm run dev`, then open `http://localhost:5173/blog`.
- **To publish:** set `draft: false` and set `date` and `updated` to the day it goes live.
  - A link from a published post to a post that is still a draft shows as plain text until that post is published too.
- Every claim was checked against the official page on 1 December 2026 where one could be fetched.
- Below are the points that couldn't be confirmed, or where official sources disagree. Each post says so in its text
  where it matters.

## Images (all posts)

- **Covers:** every post has one in the app's style. It is also the picture shown when the post is shared.
- **Screenshots:**

  | Post | Images |
  |---|---|
  | 1 | CAMS form, KFintech form, NSDL e-CAS subscribe page, CDSL CAS login (official sites, example values only, nothing submitted) |
  | 2 | PocketFolio's family view (demo family) |
  | 4 | The XIRR spreadsheet, as a drawn figure |
  | 5 | "Stocks you own through funds" (demo family) |
  | 6 | A fund's benchmark score (demo, matches the post's 68 example) |
  | 7 | MF Central's MITRA link and MITRA's PAN screen |
  | 8 | The FIRE calculator with the post's example |

  Post 3 has only its cover.
- **To fix:** in the KFintech screenshot the outlines cross the small "Enter Email ID" and "Enter Password" labels. The
  script is fixed, but repeat automated visits to KFintech were blocked here. To replace the image, run once:
  `cd web && PLAYWRIGHT=… CHROME=… node scripts/blog-shots/official.mjs kfintech`.
- **Captcha pictures:** the NSDL and KFintech screenshots show the site's captcha picture. It's harmless, but say if
  you'd rather have it blurred.
- **Step text changed to match the live pages:**
  - Post 1, KFintech step 2: the "With zero balance folio" box appears only for Summary. Detailed asks for a period
    instead.
  - Post 7, MITRA step 2: the page asks for "PAN/PEKRN".
- **Not changed, for you to decide:** post 7 says "The KFintech CAS page offers the same statement". KFintech's
  Detailed CAS has no zero-balance option, unlike CAMS's.
- **Post 5:** the post now calls the view by its name in the app, "Stocks you own through funds", under Insights.

## 1. `cas-statement-download-password`: download your CAS and open it

The password rules are now taken from the official pages only:

| Statement | Password |
|---|---|
| CAMS | You set it on the request form |
| KFintech | You set it on the request form |
| NSDL eCAS | The PAN in capitals ([NSDL CAS FAQ](https://nsdlcas.nsdl.com/ecas/ecas.php)) |
| CDSL eCAS | The PAN in capitals ([CDSL CAS FAQ](https://www.cdslindia.com/CAS/FAQ.html)) |

The "NSDL uses the 8-digit client ID" claim in some guides is contradicted by NSDL's own FAQ. This also settles the
landing page's FAQ 2 (M25a "Later").

Points to check:
- **KFintech password length:** the page states only a minimum. Its form field takes at most 12 characters, but its
  validation allows 8–20. The post says to keep it to 12 or fewer.
- **CAMS password text:** CAMS says the password is "alphanumeric", but also requires a special character. The post
  tells readers to include one.
- **Monthly CAS dates:** the sources disagree.
  - AMFI says the 10th.
  - SEBI's MF FAQ says the 15th.
  - SEBI's circular of 14 Feb 2025 says the 12th by email and the 15th by post for the depository eCAS.
  - The post uses SEBI's dates.
- **One CAS per email address:** CAMS's CAS form doesn't say how folios are grouped. The post cites the closest
  official line, from CAMS's transaction statement form.
- **MF Central:** its FAQ doesn't say whether the downloaded CAS has a password.
- **Fund-house statement passwords** (SBI, HDFC and so on) were not checked. The post says each fund house sets its own.

## 2. `track-family-mutual-funds-one-place`: track the whole family in one place

- **MF Central:** no FAQ mentions adding a family member's PAN, so the post says "we did not find" one. No cost claim is
  made for it.
- **Zerodha's family view:** its page doesn't say whether mutual funds are included. The post makes no claim either way.

## 3. `cams-kfintech-nsdl-cdsl-cas-difference`: which statement, and why funds show twice

- **Investors with mutual funds in demat only:** the sources disagree.
  - AMFI says the depository sends them a CAS.
  - CDSL's and NSDL's FAQs say they get a transaction statement instead.
  - The post follows CDSL.
- **Minors' folios:** AMFI says they aren't consolidated. It's unconfirmed whether a CAMS/KFintech mail-back includes
  them when you use the email on that folio.
- **Added by Claude:** PocketFolio keeps one row when the same fund for the same person is in both a CAS and an eCAS, and
  uses the newer statement's figures. This is checked against `engine/tests/test_build.py`.

## 4. `xirr-sip-family`: XIRR for SIPs and for the whole family

- **Stamp duty:** 0.005% is worked out from SEBI's FAQ example (₹500 on ₹1 crore). No official page states the
  percentage outright, and the post says so.
- **Checking the figures:** every figure was computed by script with Excel's documented formula. Excel itself wasn't
  run.

## 5. `mutual-fund-overlap`: are your five funds really one fund?

- **Newer SEBI rules:** the post cites SEBI's Master Circular of 20 March 2026 (in force 1 April 2026) and the overlap
  circular of 26 February 2026, which are newer than the M23 research.
- **50% cap on sectoral and thematic funds:** the post reads it as applying against the fund house's own other equity
  schemes. The circular says only "other equity schemes".
- **sharpely's overlap tool:** it's unclear whether it is free or needs an account. The post says so.
- **Direct and regular plans** share one portfolio. This is stated without a cited source.

## 6. `mutual-fund-benchmark-scorecard`: is your fund beating its benchmark?

- **AMFI's fund performance table** sits in an iframe whose columns couldn't be read. The post says so.
- **niftyindices.com** timed out. That it offers TRI history rests on a search snippet.
- **AMFI's 2026 regulations:** AMFI now cites the "SEBI (Mutual Funds) Regulations, 2026". How the 2018 and 2021
  benchmark circulars carry over wasn't confirmed.
- **First-tier index examples:** the mid-, small- and flexi-cap examples come from the plan's category map (§21.4),
  not from AMFI's list.

## 7. `find-parents-mutual-funds-shares`: finding a parent's funds and shares

- **IEPF and MCA sites:** both refused automated requests. The IEPF and MCA steps rest on SEBI's FAQ and on
  search-indexed copies of their pages. Please open https://www.iepf.gov.in and check:
  - search by PAN;
  - transmission is needed before filing form IEPF-5;
  - the company's nodal officer verifies the claim.
- **Transmission limits:** the post uses SEBI's circular of 23 July 2026, in force about 22 August 2026.
  - NSDL's and CDSL's own pages still show older limits (₹1 lakh and ₹5 lakh), and the post notes this.
  - The reading that fund units held as a statement of account fall under the "physical" limits comes from a footnote.
    Worth a second look.
- **MITRA:** its search rules (fields needed, 10 searches a day) come from MF Central's FAQ only.
- **AIS for a legal heir:** the post tells readers to check after approval. That incometax.gov.in replaces AIS with
  "Form No. 168" from tax year 2026-27 was left out.
- **Nominee counts** were left out, because the 2025 rule change couldn't be confirmed.

## 8. `fire-number-india`: why 25× may not be enough

- **Figures match the calculator:** every number was computed with `web/src/lib/fire.ts` itself, using the same defaults
  as `/fire`.
- **The 3–3.5% Indian safe withdrawal rate** (Raju and Saraogi, 2024) is quoted via Business Today, because SSRN refused
  the request. The post marks it as secondary.
- **Tax under the Income-tax Act, 2025:** the official pages refused requests. Please confirm that:
  - the 12.5% rate above ₹1.25 lakh and slab-rate tax on debt funds and FDs still apply;
  - the new Act has applied since 1 April 2026.
- **No official hospital-cost inflation series** was found. The post gives no private figures.
