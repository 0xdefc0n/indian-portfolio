---
title: How to track your whole family's mutual funds and shares in one place
description: Track your family's mutual funds and shares in one place: upload each person's CAMS, KFintech or CDSL statement and see everyone together, with one login.
date: 2026-12-02
updated: 2026-12-02
draft: false
tags: [family, getting-started, mutual-funds]
---

You can see your whole family's mutual funds and shares in one place by uploading each person's statement to PocketFolio. One login holds everyone, and your parents or spouse don't need to sign up for anything.

*Last checked: 2 December 2026.*

## How does a family portfolio tracker work?

You do the same thing for each person in the family:

1. Download their statement. This is a PDF from CAMS, KFintech or CDSL, or a file from their broker.
2. Upload it in PocketFolio with the "Add asset" button.
3. Open the dashboard. That person now shows up next to everyone else.

PocketFolio works in your phone's browser, so there is nothing to install. You can add it to your home screen if you like. You sign in with Google, or with a one-time link sent to your email.

## What do I need for each person?

Each person needs a statement for their mutual funds. If they also own shares, add a second one for those.

- For mutual funds, get a CAS (a statement of all your mutual funds) from CAMS or KFintech. It covers every fund house, even if the person has no demat account (where your shares are kept). It goes to the email on their folios (their accounts with each fund house). Here is [how to download it from CAMS or KFintech](/blog/download-mutual-fund-statement-cams-kfintech).
- For shares and ETFs, get a CDSL statement. If it also lists an NSDL demat account, PocketFolio reads that part too. Here is [how to download your CDSL statement](/blog/download-cdsl-statement).
- If a CDSL statement isn't possible, use a holdings file from Zerodha, Groww or Dhan. Here is [how to download your holdings file](/blog/download-holdings-file-zerodha-groww-dhan).

PocketFolio can't read a statement issued by NSDL itself yet. If someone's demat account is only with NSDL, add their shares with their broker's holdings file.

FD, PPF, EPF, gold, silver and gold bonds have no statement to upload. You type those in by hand.

You never type anyone's PAN (their income tax ID) into a form. PocketFolio reads the PAN printed on each statement. It files the statement under the right person, and creates that person if they're new.

## How do I add a statement?

1. Tap "Add asset".
2. Pick "Mutual funds" for a CAMS, KFintech or CDSL PDF. Pick "Stocks & ETFs" for a CDSL PDF or a broker file.

![PocketFolio's Add asset window. "Mutual funds" (CAMS, KFintech or CDSL PDF) is marked 1 and "Stocks & ETFs" (CDSL PDF or broker file) is marked 2. Fixed deposit, PPF, EPF, Gold, Silver and Gold bonds sit below under "Enter by hand".](add-asset.png "Step 2: pick Mutual funds or Stocks & ETFs. Demo family, made-up figures.")

3. Under "Statement PDF", choose the file from your phone or computer.
4. If the PDF has a password, tap "Has a password? Add it" and type it in.
5. Tap "Add statement".

![The Add mutual funds form. The "Statement PDF" box holds a file called Asha-CAMS-statement.pdf (1), the "PDF password" box shows dots (2), and the "Add statement" button is marked 3.](upload-form.png "Steps 3 to 5: choose the PDF, add its password, then tap Add statement. Demo data.")

PocketFolio first tries the PANs of family members it already knows as the password. A CDSL statement's password is the holder's PAN in capitals. So once that person is in PocketFolio, their CDSL statement often opens by itself. The password is used once to open the file and is never saved.

While it works, you'll see "Uploading", then "Reading statement", then "Updating dashboard".

A broker file has no PAN in it, so PocketFolio asks whose file it is. When that person's CDSL or CAMS statement comes in later, it asks "Is this the same person?" Say yes to join the two.

## What will I see after uploading?

The Family card shows "Everyone", the whole family's total. Below it, each person has their own value and share of the family.

![PocketFolio's Family card for a demo family. "Everyone" shows the total for 2 members. Asha and Vikram each show their value and their share of the family. Below, "Where it's invested" splits the money into Mutual funds, Stocks & ETFs, FD, PPF & EPF, and Gold & silver.](family-overview.png "Everyone first, then each person. Demo family, made-up figures.")

The money is split into mutual funds, stocks and ETFs, FD, PPF and EPF, and gold. You also see returns and XIRR (your yearly return, counting when you invested). XIRR is shown for each fund, each person and the whole family. Your SIPs are listed too.

Values update every day from AMFI's fund prices and from market prices. New purchases appear when you upload a newer statement. PocketFolio doesn't fetch statements for you or link to any account.

## How is this different from other family portfolio apps?

In many family apps, each member needs their own account. That is hard when a parent doesn't use apps. This table uses each app's own pages, as of December 2026.

| App | How family members are added | What it covers | Cost |
|---|---|---|---|
| [MF Central](https://www.mfcentral.com/) | [Each person signs up](https://app.mfcentral.com/investor/signup) separately, with their own PAN and an OTP | One person's mutual funds, all fund houses | Not stated on its site |
| [Zerodha Console](https://support.zerodha.com/category/console/profile/account/articles/family-account) | Each member has a Zerodha account and approves by SMS link | Up to 10 Zerodha accounts, view only | [No charge](https://zerodha.com/z-connect/console/introducing-family-portfolio-view-on-console) |
| [Groww](https://groww.in/updates/family-account) | Each member gives an OTP and their Groww PIN | Their Groww accounts, on your phone | Not stated on the page |
| [INDmoney](https://www.indmoney.com/networth/family-accounts) | Each member has an INDmoney account and accepts your request | What each member tracks in their own account | Free |
| [MProfit](https://www.mprofit.in/investors) | It tracks every PAN in your family | Shares, funds, bonds and more | From ₹18,000 a year |
| [Portfolio360](https://www.portfolio360.co.in/pricing) | A view for spouse and parents, on the Pro plan | Statement and broker file imports | Pro is ₹1,499 a year |
| PocketFolio | You upload their statements, and they don't sign up | Mutual funds and shares from statements, plus FD, PPF, EPF and gold typed in | Free today |

Each of these does some things well. MF Central is the official site from CAMS and KFintech, where you can change a bank mandate or contact details. Zerodha's Console has [tax reports](https://zerodha.com/z-connect/updates/tax-filing-simplified-with-zerodha-consoles-tax-reports) for filing returns. MProfit makes ITR-ready capital gains reports. Portfolio360's free plan takes unlimited statement and broker imports. INDmoney's family view is free and covers many kinds of assets, from bank balances to EPF.

## What can't PocketFolio do yet?

- It works by upload only. To see new purchases, you upload a newer statement.
- It can't read NSDL's own statement yet. Use the broker's holdings file instead.
- It doesn't make tax reports or give advice.
- It's free today. Some features may become paid later, and PocketFolio will say which ones first.

## Is my family's data safe?

The statement PDF is deleted after PocketFolio reads it. Your data is encrypted (AES-256), with a separate key for each family. PocketFolio doesn't read your email or SMS. The [security page](/security) has the details.

If you look after your parents' or spouse's money, read [how to add their investments](/blog/add-parents-spouse-investments). When you're ready, [sign in here](/login).

## Sources

- [MF Central home page](https://www.mfcentral.com/)
- [MF Central sign up](https://app.mfcentral.com/investor/signup)
- [Zerodha support: linking family accounts](https://support.zerodha.com/category/console/profile/account/articles/family-account)
- [Zerodha Z-Connect: family portfolio view on Console](https://zerodha.com/z-connect/console/introducing-family-portfolio-view-on-console)
- [Zerodha Z-Connect: tax reports on Console](https://zerodha.com/z-connect/updates/tax-filing-simplified-with-zerodha-consoles-tax-reports)
- [Groww: family account](https://groww.in/updates/family-account)
- [INDmoney: family accounts](https://www.indmoney.com/networth/family-accounts)
- [MProfit: plans for investors](https://www.mprofit.in/investors)
- [Portfolio360: pricing](https://www.portfolio360.co.in/pricing)
- [CAMS: consolidated account statement](https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement)
- [KFintech: consolidated account statement](https://mfs.kfintech.com/investor/General/ConsolidatedAccountStatement)
- [CDSL: CAS login](https://www.cdslindia.com/CAS/LoginCAS.aspx)
