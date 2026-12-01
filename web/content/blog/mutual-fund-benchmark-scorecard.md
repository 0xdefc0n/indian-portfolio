---
title: "Is your mutual fund beating its benchmark? How to check"
description: What a fund's benchmark is, why SEBI makes funds compare against the Total Return Index, and how rolling returns show if a fund keeps up.
date: 2026-12-01
updated: 2026-12-01
draft: true
tags: [benchmark, funds, returns]
---

Every mutual fund in India names an index it should be judged against. Most people never look it up, and the return they see in an app is one number over one period. This post explains what a benchmark is, where to find your fund's, why the "Total Return" version of the index matters, and how to check a fund over many periods instead of one.

*Last checked: 1 December 2026.*

## What is a mutual fund's benchmark?

A benchmark is the market index that a fund house says its scheme should be compared with. SEBI requires every scheme to name it in its scheme documents and to choose one that matches the scheme's objective, asset allocation and strategy ([SEBI circular, 4 January 2018](https://www.sebi.gov.in/legal/circulars/jan-2018/benchmarking-of-scheme-s-performance-to-total-return-index_37273.html)).

Since 1 December 2021 most equity and debt funds have two tiers of benchmark ([SEBI circular, 27 October 2021](https://www.sebi.gov.in/legal/circulars/oct-2021/guiding-principles-for-bringing-uniformity-in-benchmarks-of-mutual-fund-schemes_53539.html)):

- **First tier:** a broad index that reflects the fund's category, the same for every fund in that category. For large-cap funds, SEBI's example is the "S&P BSE 100 Index or NSE 100 Index". AMFI publishes the list for each category.
- **Second tier:** optional, chosen by the fund house to reflect the manager's style.

Sectoral and thematic funds, index funds and ETFs have a single benchmark. So a mid-cap fund answers to a mid-cap index, and a banking fund to a banking index. Comparing a small-cap fund with the Sensex tells you how the market did, not how the fund did.

## Why compare with the Total Return Index and not the price index?

Because the price index leaves out dividends, and the fund doesn't. The index level on the news is the price index, which moves only with share prices. The Total Return Index (TRI) also adds back the dividends the companies pay out.

SEBI's 2018 circular puts it plainly: the price index "only captures capital gains of the index constituents", while the TRI "takes into account all dividends/ interest payments" as well, so the TRI "is more appropriate as a benchmark". From 1 February 2018 every scheme's performance has to be benchmarked to the TRI of its chosen index, and the 2021 circular repeats that all benchmarks "should necessarily be Total Return Indices".

A made-up example shows why it matters:

| Over one year | Return |
|---|---|
| Index, price only | 10% |
| Dividends paid by the index's companies | about 1.5% |
| Index, total return (TRI) | about 11.5% |
| A fund, after its costs | 11% |

Against the price index the fund looks ahead. Against the TRI it is half a point behind. The price index flatters every fund by roughly the index's dividend yield, every year. Before 2018 most equity funds were compared with the price index (SEBI's circular says so), so older reports may use the kinder yardstick.

## Where do you find your fund's benchmark?

It is printed in the fund's own documents, and the index values are public.

1. **Scheme Information Document (SID):** on the fund house's website, under the scheme's downloads. The benchmark is named there.
2. **Monthly factsheet:** fund houses print each scheme's returns next to its benchmark's, usually over 1, 3 and 5 years and since launch, for the regular and direct plans.
3. **AMFI:** on [amfiindia.com](https://www.amfiindia.com/otherdata), go to Research Information, then Other Data. "List of benchmark indices intended to be used by AMCs as 1st tier benchmarks" gives the index for each category. The same page links to AMFI's [Fund Performance](https://www.amfiindia.com/otherdata/fund-performance) page of scheme-wise returns. That table loads inside the page and we couldn't read it with our tools when checking this post, so we can't confirm which columns it shows today.
4. **The index itself:** NSE's index company publishes historical Total Returns Index values on the [niftyindices.com historical data page](https://www.niftyindices.com/reports/historical-data). The site timed out for us on 1 December 2026; try again later if it does for you.

## Why can a single return figure mislead?

A point-to-point return depends heavily on the two dates you pick. A made-up fund's 3-year return measured just after a sharp fall looks poor. Six months later, after a recovery, the same fund's 3-year return looks excellent, though nothing about how it is run has changed.

The 1, 3 and 5-year returns in an app all end today. A fund with one great year five years ago can show a strong 5-year figure long after it stopped keeping up.

## What do rolling returns show?

Rolling returns repeat the same calculation for every possible end date, so you see the whole range instead of one point. A 3-year rolling series works out the 3-year return ending at every month-end. With 10 years of month-end prices you get 85 such periods.

Then you can ask a sharper question: in how many of those periods did the fund beat its index? You can do this in a spreadsheet:

1. Download the fund's NAV history ("Download NAV" in AMFI's Quick Access menu) and the index's TRI history from niftyindices.com.
2. Keep one value per month: the last one of each month, for both.
3. From the 37th month onwards, work out each 3-year return as (value now ÷ value 36 months earlier) to the power 1/3, minus 1. Do it for the fund and for the index.
4. Mark each month where the fund's figure is higher. Divide the marked months by the total.

A fund that beat its index in 8 of every 10 rolling periods has behaved differently from one that beat it in 3 of 10 but had one spectacular stretch. Neither number says what happens next.

## Does a regular plan or a direct plan change the answer?

Yes. Both plans hold the same portfolio, but they charge different costs, and the index pays no costs at all.

Since 1 January 2013 every scheme has had a direct plan for money that doesn't come through a distributor. SEBI required it to "have a lower expense ratio excluding distribution expenses, commission, etc." and its own NAV ([SEBI circular, 13 September 2012](https://www.sebi.gov.in/legal/circulars/sep-2012/steps-to-re-energise-mutual-fund-industry_23440.html)). AMFI publishes every scheme's expense ratios on its [TER page](https://www.amfiindia.com/ter-of-mf-schemes), where the main charge is now shown as the Base Expense Ratio under the SEBI (Mutual Funds) Regulations, 2026.

With made-up numbers: if a direct plan's NAV grows 12% a year and the regular plan's 11%, ₹10 lakh becomes about ₹31.1 lakh in the direct plan and ₹28.4 lakh in the regular plan after 10 years. A regular plan can trail its index while its direct twin is ahead. When you check, compare the plan you actually hold.

## How does PocketFolio's benchmark score work?

PocketFolio gives each equity fund and share a score from 0 to 100 against its category's index. A fund that did exactly what its index did scores 50. It needs at least 3 years of history.

Here is the method in plain words:

1. **The index.** Each category gets SEBI's first-tier type of index, using NSE's TRI: Nifty 100 for large-cap, Nifty Midcap 150 for mid-cap, Nifty Smallcap 250 for small-cap, Nifty 500 for flexi-cap, ELSS, value and similar funds. Sectoral and thematic funds get the sector index that matches their name, or the Nifty 500 when none does. Your fund's SID may name the BSE version of its index instead, which holds similar companies but isn't identical.
2. **Monthly points.** It takes month-end NAVs and index values, for up to the last 10 years. Under 36 months, there is no score.
3. **Half the score: return after adjusting for risk.** It uses the risk-adjusted return measure from [Morningstar's rating method](https://s25.q4cdn.com/634000362/files/doc_downloads/1/1157231.pdf), which counts falls more heavily than rises, for the fund and for the index over 3, 5 and 10 years. The periods are weighted the way Morningstar weights them for the history available. The gap, in percentage points a year, becomes 50 + 10 × the gap, kept between 0 and 100. One point a year ahead gives 60.
4. **The other half: consistency.** It counts the share of rolling 3-year periods, one ending at every month-end, in which the fund beat the index. When there are at least 12 rolling 5-year periods, it does the same for those and averages the two.
5. **The score** is the average of the two halves. 70 to 100 reads "Ahead of its index", 40 to 69 "Close to its index", 0 to 39 "Behind its index".

A made-up fund with eight years of history:

| Part | Result | Points |
|---|---|---|
| Risk-adjusted return | 2 points a year ahead of the index | 70 |
| Rolling 3-year periods | beat the index in 6 of every 10 | 60 |
| Rolling 5-year periods | beat the index in 7 of every 10 | 70 |
| Consistency (average of the two) | | 65 |
| **Score** | half of 70 plus half of 65, rounded | **68, close to its index** |

![A fund's benchmark score in PocketFolio: 68 out of 100, close to its index (Nifty 500 TRI), with the lines "Beat Nifty 500 TRI in 7 of every 10 rolling 5-year periods" and "2 points a year ahead after adjusting for risk", and the fund's 3- and 5-year yearly returns next to the index's.](benchmark-score.png "The same made-up fund as it appears in a fund's details in PocketFolio.")

A few details matter when you read a score:

- It changes once a month, at month-end.
- Regular and direct plans are scored separately, so a regular plan usually sits a little below its direct twin, by its extra cost.
- An IDCW (dividend) option shows the score of the same scheme's growth option, because its NAV drops at each payout.
- Index funds and ETFs aren't scored (they track their index). Neither are debt, hybrid, fund-of-funds and solution-oriented schemes for now.
- A share is scored against the Nifty 50 TRI, with its sector's index as a second line. Share scores use prices only, so dividends aren't counted and a high-dividend share scores a little low.

The free routes above give you the same answer for one fund at a time: the factsheet for trailing returns, and a spreadsheet for the rolling count. PocketFolio does it for every fund and share in your family's uploaded statements at once. Either way, the score describes the past. It isn't a rating to buy, hold or sell.

## What can a benchmark comparison tell you, and what can't it?

It tells you how a fund has done against the market it invests in, after its costs. It can't tell you what the fund will do next.

- A fund can lag its index while its style is out of favour and lead in the next stretch. Rolling periods show this better than one figure.
- A fund that changed category or manager may have a history that no longer describes it.
- A score says nothing about how your funds fit together ([mutual fund overlap](/blog/mutual-fund-overlap)) or what your own money earned with your dates of buying ([XIRR](/blog/xirr-sip-family)).

## Sources

- [SEBI circular SEBI/HO/IMD/DF3/CIR/P/2018/04, Benchmarking of Scheme's performance to Total Return Index, 4 January 2018](https://www.sebi.gov.in/legal/circulars/jan-2018/benchmarking-of-scheme-s-performance-to-total-return-index_37273.html)
- [SEBI circular SEBI/HO/IMD/IMD-II DF3/P/CIR/2021/652, Guiding Principles for bringing uniformity in Benchmarks of Mutual Fund Schemes, 27 October 2021](https://www.sebi.gov.in/legal/circulars/oct-2021/guiding-principles-for-bringing-uniformity-in-benchmarks-of-mutual-fund-schemes_53539.html)
- [SEBI circular CIR/IMD/DF/21/2012, Steps to re-energise Mutual Fund Industry (direct plans), 13 September 2012](https://www.sebi.gov.in/legal/circulars/sep-2012/steps-to-re-energise-mutual-fund-industry_23440.html)
- [AMFI, Other Data (first-tier benchmark list, scheme performance)](https://www.amfiindia.com/otherdata)
- [AMFI, Fund Performance](https://www.amfiindia.com/otherdata/fund-performance)
- [AMFI, Total Expense Ratio of mutual fund schemes](https://www.amfiindia.com/ter-of-mf-schemes)
- [NSE Indices, historical data (price and Total Returns Index)](https://www.niftyindices.com/reports/historical-data)
- [Morningstar, The Morningstar Rating for Funds, methodology, April 2023](https://s25.q4cdn.com/634000362/files/doc_downloads/1/1157231.pdf)
