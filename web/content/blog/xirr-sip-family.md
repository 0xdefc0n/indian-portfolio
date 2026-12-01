---
title: XIRR explained for Indian SIPs, and one XIRR for the whole family
description: What XIRR means for a SIP, how it differs from CAGR and absolute return, how to work it out in Excel or Google Sheets, and how to get one family figure.
date: 2026-12-01
updated: 2026-12-01
draft: true
tags: [xirr, returns, family, funds]
---

Your fund app shows a number called XIRR next to every SIP, and it rarely matches the "gain %" printed beside it. That is expected: the two figures answer different questions. This post explains what XIRR measures, how to check it yourself in a spreadsheet, and how to get a single XIRR for everyone in your family.

*Last checked: 1 December 2026.*

## What is XIRR, in plain words?

XIRR is the yearly rate of return that your money earned, taking into account the date each rupee went in and came out. It is the right measure for a SIP, because a SIP puts money in on many different dates.

Think of it this way. Imagine a deposit that paid one fixed yearly rate on every rupee from the day it went in. XIRR is the rate at which that deposit would leave you with exactly what your fund is worth today, after any withdrawals along the way.

## How is XIRR different from absolute return and CAGR?

Absolute return ignores time, CAGR handles only one deposit, and XIRR handles any number of deposits and withdrawals on any dates.

| Measure | What it calculates | When it is useful |
|---|---|---|
| Absolute return | (Value today − amount put in) ÷ amount put in | A quick look, for any period |
| CAGR | The yearly growth rate between one starting amount and one ending amount | A single lump sum, or an index over a period |
| XIRR | The yearly rate that matches every dated cash flow | SIPs, top-ups, part withdrawals, a whole portfolio |

For a single lump sum, CAGR and XIRR agree. ₹5,00,000 invested on 1 December 2021 and worth ₹8,05,000 on 1 December 2026 gives about 9.99% a year either way.

For a SIP they do not. Take a SIP of ₹10,000 on the 1st of every month from December 2025 to November 2026: 12 instalments, ₹1,20,000 in total. On 1 December 2026 the units are worth ₹1,30,000.

- Absolute return: ₹10,000 ÷ ₹1,20,000 = **8.33%**.
- XIRR: **15.72%** a year.

The XIRR is higher because the money was not invested for a full year. The first ₹10,000 was in the fund for 12 months, the last ₹10,000 for only one. On average your money was invested for about six and a half months, and earning ₹10,000 on ₹1,20,000 over that short a time works out to a much higher yearly rate. There is no single "start date" for CAGR to use here, which is why CAGR is the wrong tool for a SIP.

## How do I calculate XIRR in Excel or Google Sheets?

Put each cash flow on its own row with its date, enter money you put in as a negative number, add today's value as a positive number on today's date, and use the `XIRR` function. Both [Excel](https://support.microsoft.com/en-us/office/xirr-function-de1242ec-6477-445b-b11b-a303ad9adc9d) and [Google Sheets](https://support.google.com/docs/answer/3093266) have it, with the amounts first and the dates second.

1. In column A, type the dates. In column B, type the amounts.
2. Enter each SIP instalment as a negative amount, because the money left your bank account.
3. In the last row, enter today's date and the current value of the units as a positive amount, as if you sold everything today.
4. In an empty cell, type `=XIRR(B2:B14, A2:A14)` and format the cell as a percentage.

![A spreadsheet with the SIP's dates in column A (1), the twelve instalments as negative amounts in column B (2), today's value of ₹1,30,000 as a positive amount in the last row (3), and =XIRR(B2:B14, A2:A14) in cell D2 returning 15.72% (4).](xirr-sheet.png "The four steps in a spreadsheet. The numbers match the steps above.")

For the SIP above, the sheet looks like this:

| | A (date) | B (amount, ₹) |
|---|---|---|
| 2 | 01-12-2025 | −10,000 |
| 3 | 01-01-2026 | −10,000 |
| 4 | 01-02-2026 | −10,000 |
| 5 | 01-03-2026 | −10,000 |
| 6 | 01-04-2026 | −10,000 |
| 7 | 01-05-2026 | −10,000 |
| 8 | 01-06-2026 | −10,000 |
| 9 | 01-07-2026 | −10,000 |
| 10 | 01-08-2026 | −10,000 |
| 11 | 01-09-2026 | −10,000 |
| 12 | 01-10-2026 | −10,000 |
| 13 | 01-11-2026 | −10,000 |
| 14 | 01-12-2026 | 1,30,000 |

`=XIRR(B2:B14, A2:A14)` returns **15.72%**. We checked this figure with our own calculation using the same method Excel describes: every payment is discounted on a 365-day year, and the rate is adjusted until the total comes to zero.

A few things trip people up:

- **Dates must be real dates, not text.** Microsoft's page says dates should not be entered as text, and an invalid date gives a `#VALUE!` error. If your sheet is set to Indian date order (DD-MM-YYYY), type dates that way, or use `=DATE(2025,12,1)` to be safe.
- **You need at least one negative and one positive amount.** Otherwise Excel returns `#NUM!`.
- **Use the current value, not the invested amount, in the last row.** Current value = units held × latest NAV.

You can get the dates and amounts from a detailed CAS (Consolidated Account Statement). Our guide on [downloading your CAS](/blog/cas-statement-download-password) covers where to get one.

## What about redemptions, dividends, switches and stamp duty?

Every rupee that leaves your bank is a negative entry and every rupee that comes back is a positive entry, on the date it moved.

- **Redemptions (withdrawals).** Enter the amount you received as a positive number on the redemption date. If the SIP above had a ₹20,000 withdrawal on 1 July 2026 and the remaining units were worth ₹1,08,000 on 1 December 2026, the XIRR comes to 14.37%.
- **Dividends (IDCW) paid to your bank.** Enter each payout as a positive amount on the date it was paid. If the dividend was reinvested in more units, no money moved, so leave it out; the extra units are already counted in the current value.
- **Switches between funds.** For one fund's XIRR, the switch-out is a positive entry in the old fund and the switch-in is a negative entry in the new one. For a whole portfolio, the two cancel out and you can leave both out.
- **Stamp duty.** Since 1 July 2020 ([Ministry of Finance press release](https://www.pib.gov.in/PressReleasePage.aspx?PRID=1635399)), stamp duty is charged when mutual fund units are issued. [SEBI's FAQ](https://www.sebi.gov.in/sebi_data/faqfiles/dec-2021/1639980911330.pdf) gives the example of ₹500 on units worth ₹1 crore, which is 0.005%, or about 50 paise on a ₹10,000 instalment. SEBI's FAQ says a switch-in also attracts it and a redemption does not. Your CAS usually shows it as a separate tiny line under each purchase. For XIRR, use the full amount that left your bank (₹10,000, not ₹9,999.50), so the duty counts as part of your cost.

## Why does a new SIP show a strange XIRR?

Because XIRR turns any gain or loss into a yearly rate, and a small move over a short time becomes a large yearly number.

Say you started a ₹10,000 SIP on 1 September 2026 and have paid three instalments, ₹30,000 in total.

| Value on 1 December 2026 | Absolute return | XIRR |
|---|---|---|
| ₹31,000 | +3.33% | +21.74% |
| ₹29,500 | −1.67% | −9.63% |

A ₹1,500 swing in value moves the XIRR by more than 30 percentage points. Neither figure tells you much about the fund. As a rough guide, give a SIP at least a year, and preferably three or more, before reading anything into its XIRR.

## How do I work out one XIRR for the whole family?

Put every family member's cash flows into one list, add each member's current value on today's date, and run XIRR once on the combined list. Do not average the members' XIRRs.

Here is a made-up family. Everyone's figures are as of 1 December 2026.

| Member | What they did | Put in | Worth now | XIRR |
|---|---|---|---|---|
| Asha | ₹5,00,000 lump sum on 1 Dec 2021 | ₹5,00,000 | ₹8,05,000 | 9.99% |
| Vikram | ₹10,000 SIP, Dec 2024 to Nov 2026 (24 instalments) | ₹2,40,000 | ₹2,70,000 | 11.74% |
| Meera | ₹20,000 lump sum on 1 Jun 2026 | ₹20,000 | ₹23,000 | 32.15% |

- The simple average of the three XIRRs is **17.96%**.
- The XIRR of the combined list (all 26 investments plus the three current values) is **10.15%**.

The family's ₹7,60,000 actually earned about 10% a year, not 18%. The average gives Meera's ₹20,000, held for six months, the same weight as Asha's ₹5 lakh held for five years. Weighting the average by the amount each person put in does not fix it either: that gives 11.13%, still wrong, because it ignores when the money went in.

To do this in a spreadsheet:

1. Make one sheet with four columns: member, fund, date, amount.
2. Copy in every transaction from each member's CAS, with investments negative and redemptions and dividend payouts positive.
3. Add one row per member (or per fund) with today's date and the current value as a positive amount.
4. Run `=XIRR(amounts, dates)` over the whole sheet. To see one member's XIRR, filter to that member's rows and run it again.

The same method works across a mix of wealth. If you want FDs or PPF in the family figure, add each deposit as a negative entry and today's balance as a positive one.

## Is there a quicker way than a spreadsheet?

Yes, if you are happy to upload your statements to an app. Many fund apps and broker dashboards show an XIRR for the holdings in that account. Check whether a "family" view pools everyone's cash flows or just adds up values; the totals can look right while the return figure is still per person.

[PocketFolio](/login) does the pooling for you. You upload each member's CAS or eCAS PDF; it shows an XIRR for each fund, each member and the whole family, counting stamp duty, redemptions and dividends. It also shows an "Overall" XIRR that includes FDs, PPF and EPF you enter by hand. Shares that have no buy dates (for example, from a holdings statement that shows only an average price) show "—" because an XIRR needs dates. It is free today. The spreadsheet method above gives the same answer if you would rather keep everything on your own computer.

## Sources

- [Microsoft Support: XIRR function (Excel)](https://support.microsoft.com/en-us/office/xirr-function-de1242ec-6477-445b-b11b-a303ad9adc9d)
- [Google Docs Editors Help: XIRR (Google Sheets)](https://support.google.com/docs/answer/3093266)
- [SEBI: FAQs on Indian Stamp Act, 1899 amendments (mutual fund units, switches, redemptions)](https://www.sebi.gov.in/sebi_data/faqfiles/dec-2021/1639980911330.pdf)
- [PIB, Ministry of Finance: Stamp Act amendments in effect from 1 July 2020](https://www.pib.gov.in/PressReleasePage.aspx?PRID=1635399)
