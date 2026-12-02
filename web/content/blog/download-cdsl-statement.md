---
title: How to download your CDSL CAS statement for shares, ETFs and funds
description: Download your CDSL CAS with your PAN, BO ID and date of birth, open it with your PAN in capitals as the password, and add it to PocketFolio for the family.
date: 2026-12-02
updated: 2026-12-02
draft: false
tags: [statements, shares, getting-started]
---

You can download your CDSL statement from CDSL's website. You need your PAN (income tax ID), BO ID and date of birth. The BO ID is the number of the account where your shares are kept. The PDF lists your shares, ETFs and mutual funds, and it opens with your PAN in capital letters.

*Last checked: 2 December 2026.*

## What is the CDSL CAS?

CDSL is one of India's two depositories (the companies that keep demat accounts). A demat account is where your shares are kept. The other depository is NSDL.

CDSL's statement is called a CAS (consolidated account statement). CDSL's FAQ says it covers your demat accounts at both CDSL and NSDL. It also lists the mutual funds in your folios (your account with each fund house).

CDSL emails it to you each month you have a transaction, in your demat account or in your funds. In a month with no transactions there's no statement. CDSL then sends one every six months, in April and October.

If you already get this email, you can skip the download below. The PDF in the email is the same statement.

## Is my demat account with CDSL or NSDL?

Look at your demat account number, which CDSL calls the BO ID (beneficial owner ID). If you don't know it, ask your broker. CDSL's FAQ says your depository participant (for most people, the broker) can tell you.

- A CDSL BO ID is 16 digits, all numbers. CDSL says the first 8 digits are the DP ID and the last 8 are the client ID.
- An NSDL account number starts with the letters "IN". NSDL's FAQ says its DP ID is 8 characters long, like `IN3XXXXX`, and its client ID is 8 digits.

If you have accounts at both, the depository where your older account was opened sends one statement covering both. CDSL's FAQ says you can change this. Ask the broker whose account is with the depository that sends your statement now.

## What if my account is only with NSDL?

PocketFolio can't read NSDL's own statement yet. If all your shares are in an NSDL account, add them with your broker's holdings file instead. This guide shows [how to download your holdings file from Zerodha, Groww or Dhan](/blog/download-holdings-file-zerodha-groww-dhan).

Your mutual funds don't need a demat account. Get them from the [CAMS or KFintech statement](/blog/download-mutual-fund-statement-cams-kfintech).

## What do I need?

You need the account holder's PAN, their 16-digit BO ID and their date of birth. CDSL's login page says all three are required.

To get the statement by email every month, your email has to be registered with your broker. CDSL's FAQ says you also give your consent there for statements by email.

## How do I download it?

1. Open CDSL's [CAS login page](https://www.cdslindia.com/CAS/LoginCAS.aspx). Its heading is "Log into CAS / Declare Bonafide".
2. Type the PAN in "PAN Card No" and the BO ID in "BO ID". Then pick the date in "Date of Birth".
3. Tick "I'm not a robot" and click "Submit".
4. If CDSL asks for a one-time code (OTP), type it in. CDSL sends it to the mobile number or email on the account.
5. Pick the month you want and download the PDF.

![CDSL's "Log into CAS / Declare Bonafide" page, with three boxes marked 2: PAN Card No (filled with ABCDE1234F), BO ID and Date of Birth. Below them are an "I'm not a robot" check and a Submit button.](cdsl-cas-login.png "CDSL's CAS login: the PAN, BO ID and date of birth boxes from step 2. Screenshot from cdslindia.com, 1 December 2026.")

CDSL's FAQ says you can download the statements CDSL has already sent you. A month with no statement won't be there.

For a parent, you'll need their PAN, BO ID and date of birth. If CDSL sends a code, it goes to their phone or email, so sit with them for this step.

## What is the CDSL CAS password?

The password is the PAN of the first holder (or the only holder) in capital letters, as CDSL's FAQ says. Type it like `ABCDE1234F`, not `abcde1234f`.

For a joint account, use the first holder's PAN. If Vikram is the first holder and Asha the second, the PDF opens with Vikram's PAN.

## How do I add it to PocketFolio?

1. [Sign in to PocketFolio](/login) with Google or a one-time link sent to your email.
2. Click "Add asset" and pick "Stocks & ETFs". Keep "CDSL statement" selected.
3. Under "Statement PDF", choose the file.
4. Click "Add statement".

PocketFolio first tries the PANs of the family members it already knows as the password. For someone new, click "Has a password? Add it" before step 4 and type their PAN in capitals. The password is used once to open the file and is never saved.

PocketFolio reads the PAN printed on the statement and files everything under that person. If the person is new, it adds them. The same upload brings in their shares, ETFs and mutual funds.

A CDSL statement doesn't show which purchases were SIPs (fixed amounts invested regularly, usually monthly). To see SIPs, also add that person's [CAMS or KFintech statement](/blog/download-mutual-fund-statement-cams-kfintech).

Repeat this for each person, and the "Everyone" view shows the family's wealth together. The [guide to tracking your family's mutual funds in one place](/blog/track-family-mutual-funds-one-place) has screenshots of each screen.

Values update every day from market prices and AMFI's NAVs (the daily price of one fund unit). New purchases show up when you upload a newer statement.

## Sources

- [CDSL: CAS FAQ](https://www.cdslindia.com/CAS/FAQ.html)
- [CDSL: CAS login](https://www.cdslindia.com/CAS/LoginCAS.aspx)
- [CDSL: easi FAQ, with the BO ID format (PDF)](https://www.cdslindia.com/downloads/Investors/FAQs/12.Demat%20CDSL%20Way%20-%20XII%20-%20Easi%20for%20BOs%20-%20January-2023.pdf)
- [NSDL: FAQs, with the DP ID and client ID format](https://nsdl.co.in/faqs/faq.php)
