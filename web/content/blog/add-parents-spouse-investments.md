---
title: How to track your parents' and spouse's investments in one place
description: Get your parents' and spouse's mutual fund and share statements, even if they rarely use email, and track them all from one PocketFolio login.
date: 2026-12-02
updated: 2026-12-02
draft: false
tags: [family, statements, getting-started]
---

Get a statement for each parent and your spouse, and upload each one to your own PocketFolio login. They don't need an account, an app or an OTP, and they don't have to do KYC.

*Last checked: 2 December 2026.*

## Do my parents need to sign up?

No. One login holds the whole family, and you do the uploading. PocketFolio reads the PAN (their income tax ID) printed on each statement. It then files the statement under that person, and adds them if they're new.

So if you upload your mother Meera's statement, a "Meera" appears on your dashboard. You never type her PAN into a form.

## What do I need from each of them?

For each person, you need one or two files:

- For mutual funds, a CAS (a statement of all their mutual funds) from CAMS or KFintech. It covers their funds even if they have no demat account (where shares are kept). Here is [how to download it](/blog/download-mutual-fund-statement-cams-kfintech).
- For shares and ETFs, a CDSL statement. CDSL's page asks for their PAN, their BO ID (their demat account number) and their date of birth. Here is [how to download it](/blog/download-cdsl-statement).
- Or, for shares, a holdings file from their broker (Zerodha, Groww or Dhan). Here is [how to download it](/blog/download-holdings-file-zerodha-groww-dhan).

PocketFolio can't read a statement issued by NSDL itself yet. If your father's demat account is only with NSDL, use his broker's holdings file instead.

FD, PPF, EPF, gold, silver and gold bonds have no statement to upload. You type those in by hand.

## What if my parent rarely uses email?

CAMS and KFintech send the statement only to the email registered on their folios (their accounts with each fund house). It won't come to your inbox.

You can still fill in the request form for them. Use their email on the form. You also choose the PDF password on that form, so you'll know it. Then get the file in one of these ways:

- Sit with your parent and open their inbox on their phone. Find the email from CAMS or KFintech and forward it to yourself.
- Ask them to forward it to you. Your spouse can do the same when their statement arrives.
- If the email on their folios is an old one they can't open, it has to be changed first. MF Central (the official site of CAMS and KFintech) has a "Change/Update Email Address" request. Your parent signs in there with their own PAN.

For shares, keep their PAN, BO ID and date of birth handy before you open CDSL's page. If you don't have the BO ID, their broker can tell you.

If they trade through Zerodha, Groww or Dhan, a holdings file is often the easiest. Someone has to log in to their broker account to download it, so do it together.

## How do I add their statements?

1. Tap "Add asset" in PocketFolio.
2. Pick "Mutual funds" for a CAMS, KFintech or CDSL PDF. Pick "Stocks & ETFs" for a CDSL PDF or a broker file.
3. Under "Statement PDF", choose the file.
4. If you know the password, tap "Has a password? Add it" and type it in.
5. Tap "Add statement".

The guide to [tracking your family in one place](/blog/track-family-mutual-funds-one-place) has screenshots of each step.

PocketFolio first tries the PANs of family members it already knows as the password. A CDSL statement's password is the holder's PAN in capitals. So once a parent is on your dashboard, their CDSL statements often open by themselves. The password is used once and never saved.

A broker file has no PAN in it. PocketFolio asks whose file it is, and you type a name, such as "Vikram". When Vikram's CDSL or CAMS statement comes in later, it asks "Is this the same person?" Say yes, and his holdings join up.

![PocketFolio's Family card for a demo family. "Everyone" shows the total for 2 members. Asha and Vikram each show their value and their share of the family. Below, "Where it's invested" splits the money into Mutual funds, Stocks & ETFs, FD, PPF & EPF, and Gold & silver.](family-overview.png "Each person gets their own row, with the family total on top. Demo family, made-up figures.")

The top row, "Everyone", is the whole family's wealth. Each person below shows their value and their share of the family. You also see returns and XIRR (your yearly return, counting when you invested). Both are shown for each fund, each person and the family.

## How do I keep it up to date?

Values update every day from AMFI's fund prices and from market prices. You don't need to do anything for that.

New purchases are different. A new SIP instalment or a new share shows up only when you upload a newer statement. PocketFolio doesn't fetch statements by itself or link to anyone's account.

Every few months, request a fresh CAMS or KFintech statement for each parent and upload it. Do the same with your spouse's statement when a new one arrives. PocketFolio adds the new purchases to the same person.

## Is their data private?

PocketFolio deletes the statement PDF after reading it and encrypts the data (AES-256) with a separate key for each family. It never reads anyone's email or SMS, and the [security page](/security) explains the rest.

When you have the first statement ready, [sign in](/login) and add it.

## Sources

- [CAMS: consolidated account statement](https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement)
- [KFintech: consolidated account statement](https://mfs.kfintech.com/investor/General/ConsolidatedAccountStatement)
- [CDSL: CAS login](https://www.cdslindia.com/CAS/LoginCAS.aspx)
- [MF Central](https://www.mfcentral.com/)
