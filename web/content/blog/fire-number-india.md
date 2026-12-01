---
title: "Your FIRE number in India: why 25× may not be enough"
description: How to work out a FIRE number in India, where the 25× rule comes from, and why inflation, healthcare costs, long retirements and tax push it higher.
date: 2026-12-01
updated: 2026-12-01
draft: true
tags: [fire, retirement]
---

Your FIRE number is the amount you need invested on the day a salary becomes optional. Most articles say 25 times your yearly spending. That rule comes from American market history and 30-year retirements, and several things about India push the number higher. This post explains where 25× comes from, what changes here, and works through an example using the same formulas and starting assumptions as PocketFolio's free [FIRE calculator](/fire).

*Last checked: 1 December 2026.*

## What is a FIRE number?

FIRE means financial independence, retire early. Your FIRE number is the money you need invested when you stop working, so that it can pay your household's spending until the end of your plan.

The simplest version is your yearly spending multiplied by a number. The multiple is 1 divided by the share you plan to withdraw in the first year:

| First-year withdrawal rate | Multiple of yearly spending |
|---|---|
| 4% | 25× |
| 3.5% | about 28.6× |
| 3% | about 33.3× |

One detail is often missed: the spending you multiply is your first year's spending after you stop, at the prices of that year. At 7% inflation, ₹12 lakh a year today becomes about ₹33 lakh a year in 15 years.

## Where does the 25× rule come from?

From two American studies. Both used US stock and bond returns and assumed retirements of about 30 years.

- **Bengen (1994).** William Bengen tested withdrawals against US returns from 1926. A first-year withdrawal of 4%, raised each year with inflation, "should be safe" for at least 30 years: "In no past case has it caused a portfolio to be exhausted before 33 years" ([Journal of Financial Planning, reprinted by the FPA](https://www.financialplanningassociation.org/sites/default/files/2021-04/MAR04%20Determining%20Withdrawal%20Rates%20Using%20Historical%20Data.pdf)). In his data, US inflation averaged 3% a year.
- **The Trinity study (1998).** Three finance professors at Trinity University in Texas tested withdrawal rates against US stock and bond returns from 1926 to 1995. They found that 3% and 4% withdrawals, raised with inflation, held up in most periods for portfolios mostly in stocks ([AAII Journal, February 1998](https://www.aaii.com/journal/article/retirement-savings-choosing-a-withdrawal-rate-that-is-sustainable)).

4% of a portfolio is one twenty-fifth of it, hence 25×. Bengen himself wrote that 3% was "absolutely safe" in his data, with the money lasting at least 50 years, and he told clients to take no more than 4% in the early years, especially if they retire at 60 or younger.

## Why may 25× not be enough in India?

Prices have risen faster here, early retirements last longer, healthcare costs rise faster than other prices, and withdrawals are taxed. Indian research suggests a first-year rate of 3 to 3.5%, which means roughly 29× to 33×.

### Inflation has been higher

The RBI says average CPI inflation was 8.1% a year in 2006–16 and 4.6% in 2016–26, the years since India adopted an inflation target ([RBI Bulletin, May 2026](https://www.rbi.org.in/Scripts/BS_ViewBulletin.aspx?Id=24174)). The target is 4%, with a band of 2 to 6%, renewed until March 2031. Both periods are above the 3% in Bengen's US data.

What decides how long money lasts is the gap between what it earns and how fast your spending rises. A withdrawal rate that works with a wide gap fails when the gap narrows. PocketFolio's calculator starts with 7% inflation, a cautious figure that leaves room for a household's own costs (school fees, rent, help at home) rising faster than the national average. You can change it.

### Healthcare costs rise faster

In MoSPI's consumer price index, the health index stood at 204.5 in September 2025 against 197.2 for the whole basket, both from 100 in 2012 ([MoSPI CPI release, October 2025](https://mospi.gov.in/uploads/documents/CPI/Press/PR%20September%202025.pdf)). Health prices have roughly doubled and risen a little faster than everything else. The CPI measures an average household. A retired couple spends a bigger share on health, and hospital bills can rise faster than the CPI's health index; we couldn't find an official series for hospital costs alone. The calculator treats healthcare as 10% of spending, rising at 8% a year.

### Retirements are longer

The Registrar General's life tables for 2020–24 put life expectancy at age 60 at 18.6 years: 17.5 for men and 19.8 for women ([SRS abridged life tables 2020–24](https://censusindia.gov.in/nada/index.php/catalog/47148)). That is an average, so many people live well past it, and a couple's plan has to last until the second partner's death. Someone who stops at 45 and plans until 90 needs the money for 45 years, half as long again as the 30 years the US studies tested.

### Bad years early do more damage

This is sequence-of-returns risk. A fall in the first year or two after you stop hurts far more than the same fall twenty years later, because you are selling to pay your bills while prices are low, and the money you sold never recovers. The 4% studies include bad sequences from US history; India's market history is much shorter.

### Tax comes out of withdrawals

From 23 July 2024, long-term gains on listed shares and equity funds are taxed at 12.5% on gains above ₹1.25 lakh a year, and short-term gains at 20% ([Budget speech 2024-25, para 142](https://www.indiabudget.gov.in/budget2024-25/doc/Budget_Speech.pdf)). FD interest and gains on debt funds can be taxed at your slab rate. So each year you need to withdraw a little more than you spend. The Income-tax Act, 2025 replaced the 1961 Act from 1 April 2026; check the [Income Tax Department](https://www.incometax.gov.in) for the rules in force when you withdraw.

### What Indian research suggests

A 2024 paper by Rajan Raju and Ravi Saraogi, "Balancing Acts: Safe Withdrawal Rates in the Indian Context" ([SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4697720)), recommends 3 to 3.5% for India. We couldn't open the paper itself; this figure comes from [Business Today's report](https://www.businesstoday.in/personal-finance/retirement-planning/story/senior-savings-at-risk-advisor-says-indian-retirees-must-ditch-the-4-withdrawal-rule-485445-2025-07-21), a secondary source.

## How do you work out a FIRE number that fits India?

Instead of a multiple, add up what each year of the plan will cost. These are the steps the calculator follows by default ("Year by year"):

1. **Today's spending.** Monthly household spending × 12.
2. **Split out healthcare.** Grow it at its own inflation rate and the rest at general inflation.
3. **Pick a "plan until" age.** The money has to last until then.
4. **Work out each year's spending** from the year you stop to the plan-until age.
5. **Discount each year back** to the day you stop, at the return you expect after you stop. The total is your FIRE number. One-off costs, like a child's college fees, are added in the year they fall due.

The other option in the calculator, the "Simple rule", divides your first year's spending by a withdrawal rate. It starts at 3.5%.

## A worked example

Meera and Vikram are both 40 and spend ₹1 lakh a month, ₹12 lakh a year. They want to stop at 55 and plan until 90. The example uses the calculator's starting assumptions: prices rise 7% a year, healthcare is 10% of spending and rises 8%, and everything earns 8% a year after they stop. These are assumptions for planning, not forecasts.

Their first year's spending at 55 comes to about ₹33.6 lakh. Here is what each method asks for, and how long that amount lasts on the same assumptions:

| Method | Needed at 55 | In today's ₹ | Money lasts |
|---|---|---|---|
| 4% rule (25× first year) | ₹8.40 crore | ₹3.04 crore | first short year at 82 |
| Simple rule at 3.5% | ₹9.60 crore | ₹3.48 crore | first short year at 87 |
| Year by year, to 90 | ₹10.28 crore | ₹3.72 crore | until 90 |
| Simple rule at 3% | ₹11.20 crore | ₹4.06 crore | past 90 |

The year-by-year figure, ₹3.72 crore in today's money, is about 31 times today's yearly spending. Its first year's withdrawal is 3.3% of the corpus. With 25×, the money runs short eight years before the plan ends.

Small changes in the assumptions move the answer a lot (in today's ₹):

- **Inflation 1 point higher** (8%, healthcare 9%): ₹4.35 crore, about 36×.
- **Return after stopping 1 point lower** (7%): also ₹4.35 crore, about 36×. Both narrow the same gap.
- **Plan until 85 instead of 90:** ₹3.25 crore, about 27×. **Until 95:** ₹4.18 crore, about 35×.
- **A bad first year:** if the portfolio falls 25% in their first year and earns 8% after that, the ₹10.28 crore runs short at 78. To ride that out they would need about ₹14.65 crore at 55, or ₹5.31 crore in today's money.

The calculator uses fixed returns every year. Real markets don't move that smoothly, which is why it also has a stress test with random returns.

## What are lean, regular and fat FIRE?

They are the same plan at different budgets. There is no fixed definition. The calculator uses 70% of today's spending for lean and 150% for fat. For Meera and Vikram, year by year to 90, in today's money:

| Lifestyle | Spending | FIRE number |
|---|---|---|
| Lean | ₹70,000 a month | ₹2.61 crore |
| Regular | ₹1,00,000 a month | ₹3.72 crore |
| Fat | ₹1,50,000 a month | ₹5.59 crore |

Lean FIRE comes sooner but leaves less room for the surprises above. Fat FIRE takes longer to reach and gives more slack.

## How do you check your own number?

Start with what your household actually spends. A few months of bank and card statements are a better guide than a guess. Then try the numbers several ways: a higher inflation rate, a lower return, a longer plan, a bad first year.

You can do this in a spreadsheet, or in PocketFolio's [FIRE calculator](/fire), which needs no sign-in and runs in your browser, so nothing you type is sent anywhere. Signed in, it starts from your family's actual portfolio. Whichever you use, treat the result as a rough plan, and revisit it every year as your spending and savings change.

![The FIRE calculator with the example filled in: (1) age 40, (2) monthly spending of ₹1,00,000, free at age 55. It shows ₹10.28 crore needed at 55, ₹3.72 crore in today's money, 31 times a year's spending, and a first year's withdrawal of 3.3%.](fire-calculator.png "Meera and Vikram's example in the FIRE calculator. The example doesn't set savings or a SIP, so only the amount needed at 55 matches the table above.")

## Sources

- [William P. Bengen, Determining Withdrawal Rates Using Historical Data, Journal of Financial Planning (October 1994), FPA reprint](https://www.financialplanningassociation.org/sites/default/files/2021-04/MAR04%20Determining%20Withdrawal%20Rates%20Using%20Historical%20Data.pdf)
- [Cooley, Hubbard and Walz, Retirement Savings: Choosing a Withdrawal Rate That Is Sustainable, AAII Journal, February 1998](https://www.aaii.com/journal/article/retirement-savings-choosing-a-withdrawal-rate-that-is-sustainable)
- [RBI Bulletin, Inflation Targeting in India: The Past, The Present and The Future, May 2026](https://www.rbi.org.in/Scripts/BS_ViewBulletin.aspx?Id=24174)
- [MoSPI, Consumer Price Index press release for September 2025](https://mospi.gov.in/uploads/documents/CPI/Press/PR%20September%202025.pdf)
- [Office of the Registrar General, SRS abridged life tables 2020–24](https://censusindia.gov.in/nada/index.php/catalog/47148)
- [Union Budget 2024-25, Budget speech, 23 July 2024](https://www.indiabudget.gov.in/budget2024-25/doc/Budget_Speech.pdf)
- [Income Tax Department](https://www.incometax.gov.in)
- [Raju and Saraogi, Balancing Acts: Safe Withdrawal Rates in the Indian Context, SSRN, 2024](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4697720)
- [Business Today, on Indian withdrawal-rate research, July 2025 (secondary source)](https://www.businesstoday.in/personal-finance/retirement-planning/story/senior-savings-at-risk-advisor-says-indian-retirees-must-ditch-the-4-withdrawal-rule-485445-2025-07-21)
