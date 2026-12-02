---
title: How to download your Zerodha, Groww or Dhan holdings statement
description: Where to download the holdings statement in Zerodha Console, Groww and Dhan, what it contains, and how to add each family member's file to PocketFolio.
date: 2026-12-02
updated: 2026-12-02
draft: false
tags: [brokers, shares, getting-started]
---

Your broker's holdings statement is a spreadsheet of every share and ETF in your account. Zerodha keeps it in Console under "Portfolio", Groww under "Reports" in your profile, and Dhan under "Statement & Reports".

*Last checked: 2 December 2026.*

## What is a holdings statement, and when do I need one?

A holdings statement lists the shares and ETFs (funds that trade like shares) you hold at one broker. For each one it shows how many you have. Zerodha's and Groww's files also show your average buy price.

The simplest way to add someone's shares to PocketFolio is their CDSL statement. It lists the shares in all of their demat accounts (where shares are kept). Our [guide to downloading a CDSL statement](/blog/download-cdsl-statement) shows how to get it.

Use the broker's holdings statement instead in two cases:

1. You can't get the CDSL statement for that person.
2. Their demat account is only with NSDL. PocketFolio can't read NSDL's own statement yet, so use their broker's file for their shares.

Each broker calls the file something different. Zerodha says "holdings report", Groww says "Stocks-Holding statement" and Dhan says "Holding Summary". PocketFolio calls all of them a holdings statement.

## How do I download it from Zerodha Console?

Zerodha keeps it in Console, its website for reports (console.zerodha.com). On a computer:

1. Log in to Console.
2. Click "Portfolio".
3. Click "Holdings".
4. Click "XLSX" next to "Download".

The file saves to your computer as an Excel file. If you want holdings on an older date, pick the date before you download. Zerodha's help page says you can go back to April 2017.

On Zerodha's Kite app, tap your user ID. Scroll down and tap "Portfolio" under "Console". Then tap "XLSX" next to "Download".

## How do I download it from Groww?

Groww keeps it in the "Reports" section of your profile:

1. Open your profile.
2. Tap "Reports".
3. Under "Holdings", choose "Stocks-Holding statement".
4. Tap "Download".

Groww's help page says this statement also lists your demat transactions for the dates you pick. It leaves out intraday trades (shares bought and sold on the same day).

The file is locked with a password. Groww says its reports open with your PAN (your income tax ID) in capital letters, like `ABCDE1234F`. PocketFolio first tries the family PANs it already knows, so you may not need to type it.

## How do I download it from Dhan?

On a computer, Dhan lets you download the file straight away:

1. Log in at web.dhan.co.
2. Click the profile icon at the top right.
3. Click "Journal by Dhan".
4. Go to "Statement & Reports" and click "Holding Summary".
5. Pick the date on the right.
6. Click "CSV" or "Excel" to download it.

On the Dhan app, the steps end in an email. Tap the profile icon, then "All Statements", then "Holding Summary". Tap "Email Holding Summary" and Dhan sends the file to your registered email. Save it from there.

Dhan's file shows quantity, closing price and value. It has no buy prices. After you add it, open each share in PocketFolio and use "Add buy price" to type your average price. A tradebook can fill these in too (see below).

## How do I add it to PocketFolio?

You add every family member's file from your own login. They don't need an account.

1. Sign in to PocketFolio and tap "Add asset".
2. Choose "Stocks & ETFs".
3. Tap "Broker file" at the top (1 in the picture).
4. Tap "Choose a CSV or Excel file" and pick the file you downloaded (2).
5. If PocketFolio asks for a password, tap "Has a password? Add it" and type it.
6. Tap "Add file".

The same form has a list called "Where to download a holdings statement" (3). It shows the steps for Zerodha, Groww and Dhan.

![PocketFolio's Add stocks and ETFs form with Broker file selected, the file picker, and the list of where to download each broker's holdings statement](broker-upload.png "1: Broker file. 2: Choose your file. 3: Where each broker keeps it.")

While it works, you'll see "Uploading", then "Reading statement", then "Updating dashboard".

A broker file has no PAN on it, so PocketFolio can't tell whose it is. It asks whose file it is, for example "Whose is this Zerodha holdings statement?" Pick the person under "Family member". For someone new, pick "Someone new" and type their name. Then tap "Add holdings statement".

Later you may add that person's CDSL or CAMS statement. PocketFolio then asks "Is this the same person?" Tap "Yes, same person" to keep everything under one name.

PocketFolio reads the file once and doesn't keep it. It saves only the figures, encrypted. The [security page](/security) has the details.

## Do I need a tradebook too?

No, it's optional. A tradebook is a list of every buy and sell you made. It adds the date of each buy. PocketFolio uses those dates to work out XIRR (your yearly return, counting when you invested). For Dhan, it also fills in the missing buy prices.

In Zerodha Console, click "Reports", then "Tradebook". Pick the segment (Equity for shares) and the dates, then download it as XLSX or CSV. One file covers at most 365 days, so add one file for each year.

In Groww, open your profile and tap "Reports". Under "Transactions", pick your stocks order history, choose the dates and tap "Download". The file opens with your PAN in capital letters.

You add a tradebook the same way as a holdings statement, with "Broker file". The form's "Where to download a tradebook" list covers seven brokers. They are Zerodha, Groww, Angel One, Upstox, ICICI Direct, Paytm Money and Dhan.

## How do I keep it up to date?

PocketFolio updates prices every day. It can't see new buys or sells on its own, because it never links to your broker. When you buy or sell, download a fresh holdings statement and add it again.

Our [main guide](/blog/track-family-mutual-funds-one-place) shows how to add mutual funds too, so the family's whole wealth sits in one place. You can [sign in here](/login) to start.

## Sources

- Zerodha: [What is a holdings report and how do I download it?](https://support.zerodha.com/category/console/portfolio/console-holdings/articles/holding-report)
- Zerodha: [Where can the trades that are taken for a particular period be seen?](https://support.zerodha.com/category/console/reports/articles/where-can-i-see-all-the-trades-i-ve-taken-for-a-particular-period)
- Groww: [What is a stocks transactions cum holdings statement?](https://groww.in/help/stocks/sx-reports/what-is-a-stocks-transactions-cum-holdings-statement--96)
- Groww: [What's the password to open password-protected reports?](https://groww.in/help/stocks,-f&o,-ipo-&-mtf/discoverable/what-is-the-password-to-open-my-report)
- Groww: [Where can I get the transaction history?](https://groww.in/help/my-account/ma-others/where-can-i-get-the-transaction-history)
- Dhan: [How to view or download your Holding Summary](https://dhan.co/support/statements-and-ledger/my-statements/how-to-view-or-download-your-holding-summary/)
