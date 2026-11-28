// The /fire page's questions (plan §21.3, M27): shown on the page and as FAQPage structured data. Pure: seo.ts and the
// prerender import it in Node.

export const NOT_ADVICE_FIRE = "Approximate, not investment advice. Real returns and prices won't be this smooth."

export const FIRE_FAQ: readonly { q: string; a: string }[] = [
  {
    q: "What is FIRE?",
    a: "Financial independence, retire early. It means having enough invested that it can pay your household's costs, so a salary becomes optional. Plenty of people who get there keep working, just on their own terms.",
  },
  {
    q: "What is the FIRE number?",
    a: "The amount you need on the day you stop working. This calculator adds up every year's spending from then until your 'plan until' age, rising with inflation, and works out what that is worth at the return you expect after you stop. With the starting numbers it comes to about 35 times a year's spending.",
  },
  {
    q: "Why not the 4% rule?",
    a: "The 4% rule comes from American market history and 30-year retirements. Studies of Indian returns (Saraogi and Raju, 2024) and Indian planners such as freefincal suggest 3 to 3.5% for a long retirement here, because inflation is higher and the history is shorter. The calculator shows your first year's withdrawal against that range.",
  },
  {
    q: "What are Lean and Fat FIRE?",
    a: "Lean is a tighter budget, 70% of today's spending here. Fat is a roomier one, 150%. Seeing all three side by side shows how much the lifestyle you pick moves the date.",
  },
  {
    q: "Does it include tax?",
    a: "No. The amounts are before tax on what you withdraw. Long-term gains on equity above ₹1.25 lakh a year are taxed at 12.5%, and gains on debt funds and FDs at your slab rate, so leave some room.",
  },
  {
    q: "Is what I type sent anywhere?",
    a: "No. The calculator runs in your browser, and nothing you type is sent to PocketFolio or anyone else. 'Copy link' puts your numbers after the # in the address, the part a browser never sends to a server.",
  },
  {
    q: "Is this investment advice?",
    a: "No. It's a rough plan built on fixed assumptions. Real returns jump around, and your situation has details no calculator knows. Talk to a SEBI-registered investment adviser before a big decision.",
  },
]
