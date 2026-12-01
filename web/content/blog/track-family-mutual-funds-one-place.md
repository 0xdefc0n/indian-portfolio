---
title: How to track your whole family's mutual funds and stocks in one place
description: Compare MF Central, a CAS plus a spreadsheet, broker family views and upload-based trackers for seeing a family's mutual funds and shares together.
date: 2026-12-01
updated: 2026-12-01
draft: true
tags: [family, tracking, cas, statements]
---

In many Indian families one person keeps track of the money: their own funds, a spouse's SIPs, a parent's old folios and a child's shares. Each of those people has a separate PAN, and the statements arrive in separate inboxes. This post compares the free ways to put that family's wealth in one view, with what each one does well and where it falls short.

*Last checked: 1 December 2026.*

## What are the free ways to see a family's mutual funds and shares together?

There are four common routes: MF Central, a consolidated account statement (CAS) for each person plus a spreadsheet, a broker's family view, and a tracker that reads uploaded statements. None of them does everything.

| Route | What it covers | Family members | What each person must do | Main limits |
|---|---|---|---|---|
| [MF Central](https://www.mfcentral.com/) | Mutual funds only, all fund houses, by PAN | One login per PAN | Sign up with their PAN and the mobile number registered in their folios | No shares; no family view in its FAQs |
| CAS per person + spreadsheet | Whatever the statements show: funds, and shares too if you use the NSDL/CDSL CAS | Unlimited, one tab or column per person | Request a CAS (or receive it by email) | All typing and formulas are yours |
| Broker family view (e.g. [Zerodha Console](https://support.zerodha.com/category/console/profile/account/articles/family-account)) | Holdings at that broker | Up to 10 linked Zerodha accounts | Have an account at that broker and approve the link | Nothing held elsewhere |
| PocketFolio | Mutual funds, shares and ETFs from uploaded statements, plus FD, PPF, EPF and gold typed in | One login for the family, one entry per PAN | Nothing, if you can get their statement PDF | Upload only, no automatic fetching |

## Does MF Central show the whole family?

No. MF Central shows one investor's mutual funds across all fund houses, and you sign in as that investor. For a family of four, that means four separate logins.

MF Central was set up by the two registrars, CAMS and KFintech. Its [FAQ](https://app.mfcentral.com/links/faq) says it covers "all your Mutual Fund Folios having the same PAN/PEKRN and Registered Mobile Number", in demat and non-demat form. You register with a PAN and the mobile number on your folios, and confirm with an OTP. We did not find any feature for adding a family member's PAN to your own login.

What it does well:

1. It is the official record of your folios, and you can raise service requests (bank, nominee, email changes) there.
2. You can see a summary CAS on screen straight away and download it. A detailed CAS, with every transaction, is prepared and placed on its Downloads page.
3. It shows unclaimed payouts against your folios.

What to know: its FAQ says sign-in by email is "not available at this point in time", so a folio with only an email address on it needs the mobile number added first. It also shows only mutual funds. Shares are not covered.

## How do you get each family member's statement?

Ask for a consolidated account statement (CAS) for each person. There are two kinds, and either works:

1. **CAMS + KFintech CAS (mutual funds).** On the [CAMS CAS page](https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement) or the [KFintech CAS page](https://mfs.kfintech.com/investor/General/ConsolidatedAccountStatement), choose Summary or Detailed, enter the email ID registered in the folios, and set a password for the PDF. The statement is emailed only to the address registered in the folios, so it goes to that person's inbox, not yours.
2. **NSDL or CDSL CAS (shares and funds).** If the person has a demat account, a depository CAS lists demat holdings and mutual fund folios together. [NSDL](https://nsdl.com/investor/know-your-cas) sends it monthly when there were transactions, and every six months when there were none.
3. **MF Central (mutual funds, no email needed).** Sign in with the person's PAN and the OTP on their registered mobile, then download the summary or detailed CAS.

Our guide to [downloading a CAS and opening it](/blog/cas-statement-download-password) covers the password rules. If funds appear on both kinds of statement, [this post explains why](/blog/cams-kfintech-nsdl-cdsl-cas-difference).

### What if a parent doesn't really use email?

This is common, and there are three practical ways round it:

1. **Use MF Central on their phone.** Sit with them, sign up with their PAN and the OTP that comes to their registered mobile, and download the CAS. You do not need their email for this.
2. **Check which email is on their folios.** Sometimes it is an old address they no longer open. CAMS's page points to its CAMServ chatbot and GoGreen service for updating the email online.
3. **Visit a branch.** MF Central's FAQ says that if someone has neither the registered mobile nor a password, they should visit the nearest CAMS or KFintech branch to update the mobile number.

For shares, the depository CAS goes to the email registered with the demat account. If the broker has an old email on file, update it with the broker first.

## Is a spreadsheet good enough?

For many families, yes. A Google Sheet or Excel file with one tab per person is free, works with any broker or fund house, and you can see every formula. AMFI publishes [every scheme's NAV](https://www.amfiindia.com/net-asset-value) daily, so you can look up current values.

The cost is time. You type in every purchase from each CAS, keep NAVs and share prices current, and redo the totals after each SIP instalment. Returns are the hardest part: one XIRR across several people needs every cash flow in one column with its date. Our post on [XIRR for SIPs and the whole family](/blog/xirr-sip-family) walks through it.

A spreadsheet also tends to live on one person's laptop. If that person is unavailable, the rest of the family may not know it exists.

## What does a broker's family view show?

A broker's family view shows the holdings of linked accounts at that broker, and nothing held elsewhere.

Zerodha's [support page](https://support.zerodha.com/category/console/profile/account/articles/family-account) says you can link up to 10 accounts. To link one, you enter the family member's Kite user ID, PAN, and mobile number or email. They get a verification link, valid for 2 hours, and must log in to Console to approve. The page says "You can only view holdings at a family level", and Zerodha's [announcement](https://zerodha.com/z-connect/console/introducing-family-portfolio-view-on-console) describes it as view-only.

This works well if everyone in the family already trades through the same broker. It does not help with a parent's funds bought through a bank, an agent or directly from a fund house, or with shares at a second broker.

## Where does PocketFolio fit, and where is it weaker?

It reads the same statements described above. You upload a CAMS or KFintech CAS, an NSDL or CDSL CAS, or a broker holdings statement. It tries each family member's PAN as the PDF password, reads the holder's PAN from the statement and files it under that person. Nobody else in the family needs an account.

It then values everything at the latest NAV and share price, works out XIRR per fund, per person and for the whole family, and shows which companies the family owns through its funds. FD, PPF, EPF and gold are typed in by hand. Statement PDFs are deleted after reading, and passwords are not stored; the [security page](/security) has the details.

![PocketFolio's family view for a demo family: an Everyone total at the top, each person's value and share of the family below it, then the money split into mutual funds, stocks and ETFs, FD/PPF/EPF, and gold and silver.](family-overview.png "One family view: everyone together, each person a tap away. Demo family, made-up figures.")

Where it is weaker than the other routes:

1. **Upload only.** It does not fetch statements for you and does not link to any account. Units bought after a statement's date appear when you upload a newer statement.
2. **Not an official record.** MF Central and your registrar remain the source of truth, and service requests (changing a bank account, adding a nominee) still happen there.
3. **No tax reports.** It shows long-term and short-term units for information, but it does not produce capital-gains statements.
4. **Free today.** Some features may become paid later.

## Which route suits which family?

Take Asha, who looks after her own funds, her husband Vikram's, and her parents'. Her parents hold ₹8 lakh across five fund houses, bought over twenty years.

- If everyone holds everything at one broker, the broker's family view is the least work.
- If there are a handful of folios and Asha likes control, a CAS for each person and a spreadsheet is enough.
- For her parents' service requests, such as updating a nominee or bank account, MF Central is the right place either way.
- If the family's wealth is spread across several brokers, fund houses and people, and her parents will not install an app, collecting one CAS per person and uploading them to a single tracker saves the typing.

Many families end up using two of these together: MF Central for paperwork, and a spreadsheet or tracker for the combined view.

## Sources

- [MF Central home page](https://www.mfcentral.com/)
- [MF Central FAQs (coverage, sign-in, CAS, unclaimed payouts)](https://app.mfcentral.com/links/faq)
- [CAMS: CAS - CAMS + KFintech request page](https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement)
- [KFintech: Consolidated Account Statement request page](https://mfs.kfintech.com/investor/General/ConsolidatedAccountStatement)
- [NSDL: Know your CAS](https://nsdl.com/investor/know-your-cas)
- [AMFI: Net Asset Value](https://www.amfiindia.com/net-asset-value)
- [Zerodha support: linking family accounts](https://support.zerodha.com/category/console/profile/account/articles/family-account)
- [Zerodha Z-Connect: family portfolio view on Console](https://zerodha.com/z-connect/console/introducing-family-portfolio-view-on-console)
