---
title: "Mutual fund overlap: are your five funds really one fund?"
description: What mutual fund overlap means, how to check it from fund houses' monthly portfolios, and how to see your family's real exposure to each company.
date: 2026-12-01
updated: 2026-12-01
draft: true
tags: [overlap, funds, family]
---

Many families end up with five or six equity funds across parents, spouse and children, picked at different times from different fund houses. Open their portfolios and the same handful of large companies often sits near the top of most of them. This post explains what overlap is, why it happens, how to check it yourself, and how to see what your family really owns, company by company.

*Last checked: 1 December 2026.*

## What does mutual fund overlap mean?

Overlap is the share of two funds' portfolios made up of the same stocks. SEBI's own method counts, for each stock both funds hold, the smaller of its two weights, and adds those up.

SEBI set out this method in its [February 2026 circular on scheme categories](https://www.sebi.gov.in/legal/circulars/feb-2026/categorization-and-rationalization-of-mutual-fund-schemes_99983.html) (Annexure A). Here is how it works for two made-up funds. Only the top holdings are shown; assume nothing else is common.

| Stock | Weight in Fund A | Weight in Fund C | Counted as overlap |
|---|---|---|---|
| Company P | 9% | 12% | 9% |
| Company Q | 7% | 8% | 7% |
| Company R | 6% | 5% | 5% |
| Company S | 4% | not held | 0% |
| Company T | not held | 6% | 0% |
| **Overlap** | | | **21%** |

Read 21% as: line the two portfolios up, and 21% of the money in each sits in the same stocks at matching weights. At 0% the funds share nothing; at 100% they hold identical portfolios.

## Why do large-cap funds hold so many of the same stocks?

Because SEBI's rules make every large-cap fund pick most of its stocks from the same list of 100 companies.

The rules are in SEBI's [Master Circular for Mutual Funds dated 20 March 2026](https://www.sebi.gov.in/legal/master-circulars/mar-2026/master-circular-for-mutual-funds_100491.html):

- **The definition (paragraph 3.9).** Large cap means the 1st to 100th companies by full market capitalisation, mid cap the 101st to 250th, and small cap the 251st onwards.
- **Who makes the list.** Fund houses must use the list prepared by [AMFI](https://www.amfiindia.com/otherdata/categorisation-of-stocks). AMFI ranks companies by their average full market capitalisation over the previous six months and updates the list every six months, based on data to the end of June and December. Funds then have one month to rebalance. When we checked, the latest list on AMFI's page covered January to June 2026.
- **The fund rule (paragraph 3.8).** A large-cap fund must keep at least 80% of its assets in large-cap companies.
- **One fund per category.** A fund house may run only one scheme in each category, with a few exceptions such as index funds tracking different indices. So two large-cap funds in your family are either the direct and regular plans of one scheme (which share a single portfolio) or come from two different fund houses, each choosing mostly from the same 100 companies.

Other categories add to it. A flexi-cap fund must keep at least 65% in equity but can choose any size of company, and an ELSS (tax-saver) fund must keep 80% in equity with no size limit, so both can hold the same large companies. An index fund must keep at least 95% in the securities of its index, so two Nifty 50 index funds from different fund houses hold almost exactly the same stocks by design.

SEBI's 2026 rules also limit overlap inside a fund house in a few cases. A fund house that runs both a value fund and a contra fund must keep the overlap between them at 50% or less. A sectoral or thematic fund must not overlap more than 50% with the fund house's other equity schemes, other than its large-cap scheme; existing funds have three years from February 2026 to get there. Fund houses must also publish category-wise overlap levels on their websites every month. None of these rules looks across fund houses, so they do not tell you the overlap between, say, your two large-cap funds from different fund houses.

## How do I check overlap myself from the monthly portfolios?

Download each fund's latest monthly portfolio, match the stocks by ISIN, and add up the smaller weight for every stock both funds hold.

Under paragraph 6.1 of the master circular, every fund house must publish the portfolio of every scheme as on the last day of each month, with ISINs, on its own website and on AMFI's website, within 10 calendar days of the month end, as a downloadable spreadsheet. Debt schemes also publish every fortnight. If your email is registered with the fund, the fund house must also email you these portfolio statements, with a link to view the portfolios of the schemes you hold.

1. Open [AMFI's Portfolio Disclosure page](https://www.amfiindia.com/online-center/portfolio-disclosure). Under "Select Disclosure Type", choose "Monthly Portfolio Disclosures". The page lists fund houses with links to their own disclosure pages.
2. On the fund house's page, download the spreadsheet for the latest month and find your scheme in it.
3. Copy three columns for your scheme: the company name, its ISIN and its percentage of net assets.
4. Do the same for the second fund. Put both lists in one sheet.
5. Match rows by ISIN, not by name, since names are written differently across fund houses (for example "Ltd" and "Limited").
6. For each ISIN in both lists, take the smaller of the two percentages. Add these up. That total is the overlap.

Column names and layouts differ between fund houses, so expect some tidying in step 3.

## Are there free overlap tools?

Yes. Several websites compare funds using the same monthly disclosures, so you don't have to build the sheet yourself. These are private tools, not official ones.

- [sharpely's overlap calculator](https://sharpely.in/mutual-funds/overlap-calculator) compares two funds at a time and uses the same "smaller weight" method described above, from each fund house's latest monthly portfolio. Its page shows sign-up and pricing links; we could not confirm whether the calculator needs an account.
- [freefincal's portfolio comparison tool](https://freefincal.com/mutual-fund-portfolio-comparison-tool/) is a free Google Sheets tool that compares up to five funds, showing common stocks, the overlap percentage and a sector comparison.

## What does a two-fund overlap number miss?

It tells you how similar two portfolios are, but not how much of your own money is in the same companies.

- **It ignores how much you hold.** A 60% overlap between a ₹5 lakh fund and a ₹10,000 fund changes very little. A 25% overlap between your two biggest funds may matter more.
- **The number of pairs grows quickly.** Five funds make 10 pairs, and eight funds make 28. Pair scores don't add up to a single answer.
- **It leaves out shares you own directly.** If someone in the family also holds a company's shares in a demat account, a fund comparison will not see them.
- **It is a month-end snapshot.** Portfolios are published up to 10 days after the month ends, and funds keep trading in between.

## How do I see my family's real exposure to one company?

Add up, across every fund the family holds, your value in that fund multiplied by the company's weight in the fund. Then add any shares of that company you hold directly.

Here is a made-up family with ₹11 lakh across four funds:

| Fund | Held by | Family's value in the fund | Company P's weight | Your money in Company P |
|---|---|---|---|---|
| Fund A (large cap) | Asha | ₹4,00,000 | 9% | ₹36,000 |
| Fund B (flexi cap) | Asha ₹3,00,000, Vikram ₹1,00,000 | ₹4,00,000 | 6% | ₹24,000 |
| Fund C (index fund) | Vikram | ₹2,00,000 | 12% | ₹24,000 |
| Fund D (ELSS) | Meera | ₹1,00,000 | 5% | ₹5,000 |
| **Total** | | **₹11,00,000** | | **₹89,000** |

So ₹89,000, or 8.09% of the family's ₹11 lakh in these funds, is in Company P. No single fund has more than 12% in it, and no person's statement shows it at all, yet it is one of the family's largest single holdings. If Vikram also held ₹50,000 of Company P shares directly, the family total would be ₹1,39,000.

Repeat this for every company and you get the family's real list of holdings. Company Q, at 7%, 0%, 8% and 6% in the same four funds, works out to ₹50,000, or 4.55%.

To do it in a spreadsheet:

1. List each fund once, with the family's total value in it (add up all members' holdings of that fund).
2. Paste in each fund's monthly portfolio: ISIN, company name and percentage of net assets.
3. For each row, multiply the fund's family value by the company's percentage.
4. Make a pivot table by ISIN that sums the result. Add direct shareholdings as their own rows at 100%.
5. Sort by the total. The top of the list is where the family's money is most concentrated.

## What should I do with an overlap number?

Use it to understand what your family owns. On its own, it is not a reason to buy or sell anything.

Some overlap is expected and can be deliberate. An index fund and a large-cap fund will share many stocks, and that may be exactly the mix someone chose. What the look-through shows is whether the family's combined exposure to particular companies or sectors is what you thought it was. If you want a view on what to change, that is a question for a SEBI-registered investment adviser who knows your family's goals.

## Can an app do the look-through for me?

Yes, though the spreadsheet above gives the same answer for free if you are comfortable with a pivot table.

[PocketFolio](/login) does the same calculation in its "Stocks you own through funds" panel, under Insights,. It reads each fund's holdings from the fund houses' monthly portfolio disclosures, weights them by how much each family member holds in each fund, and sums them across the family. For every company it shows your total exposure and which funds hold it, and it notes when the family holds more than one fund in the same category. You upload each member's CAS; nobody else in the family needs an account. It is free today. For tracking the whole family's wealth in one place more generally, see our post on [tracking your family's mutual funds and stocks](/blog/track-family-mutual-funds-one-place).

![PocketFolio's "Stocks you own through funds" panel for a demo family: the ten largest companies held through two funds, each with its value, the share of the portfolio, how many funds hold it and each person's share, and a sector breakdown beside it.](stocks-inside-funds.png "The family-wide look-through in PocketFolio, for a demo family with made-up holdings.")

## Sources

- [SEBI: Master Circular for Mutual Funds, 20 March 2026 (paragraphs 3.8, 3.9, 3.10 and 6.1)](https://www.sebi.gov.in/legal/master-circulars/mar-2026/master-circular-for-mutual-funds_100491.html)
- [SEBI: Categorization and Rationalization of Mutual Fund Schemes, circular dated 26 February 2026 (overlap rules and Annexure A method)](https://www.sebi.gov.in/legal/circulars/feb-2026/categorization-and-rationalization-of-mutual-fund-schemes_99983.html)
- [AMFI: Categorisation of stocks (large, mid and small cap lists)](https://www.amfiindia.com/otherdata/categorisation-of-stocks)
- [AMFI: Portfolio Disclosure](https://www.amfiindia.com/online-center/portfolio-disclosure)
- [sharpely: Mutual fund overlap calculator (private tool)](https://sharpely.in/mutual-funds/overlap-calculator)
- [freefincal: Mutual fund portfolio comparison tool (private tool)](https://freefincal.com/mutual-fund-portfolio-comparison-tool/)
