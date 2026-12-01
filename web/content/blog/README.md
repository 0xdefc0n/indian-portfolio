# Blog posts

One Markdown file per post. The file name is the URL: `fire-number-india.md` is `/blog/fire-number-india`.

```
---
title: Your FIRE number in India
description: One sentence for search results, 120–160 characters.
date: 2026-12-01
updated: 2026-12-01
draft: true
tags: [fire, retirement]
---

Intro paragraph.

## A heading phrased as the reader's question
```

- **`draft: true` keeps a post out of every build**: no page, no sitemap entry, no RSS item, no card on `/blog` or the
  landing page. A link to it from a published post turns into plain text. Only the dev server shows drafts.
- **To review a draft:** `cd web && npm run dev`, then open `http://localhost:5173/blog`. Drafts carry a "Draft" note.
- **To publish:** after the owner's OK, set `draft: false` and set `date` (and `updated`) to the day it goes live.
- **When you change a published post,** set `updated` to that day (it becomes the sitemap's `lastmod` and the article's
  `dateModified`).
- Start the body at `##`: the page shows the title as the only H1. No raw HTML; Markdown and GFM tables only.
- Every post cites its sources and carries a "Last checked" line. The page adds the "not investment advice" note and
  the call to action.
## Images

Each post's images live in a folder named after it: `fire-number-india/`.

- **Cover:** `cover.png`, 2400 × 1260. It shows at the top of the post and on its card, and is the share image
  (WhatsApp, LinkedIn, X). Make or remake it with `scripts/blog-covers.mjs`, which draws it in design system v2 from the
  title. A new post needs its drawing added to `ART` in that script.
- **In the text:** put an image on its own line, with alt text and a caption in quotes:
  `![What the screenshot shows](cams-cas-form.png "The caption under it.")`
  - Make images at 2× (`deviceScaleFactor: 2`). The build converts them to WebP and shows them at half their pixels.
  - A missing file, missing alt text, or a path outside the folder fails the build.
- **Screenshots:**
  - Official sites: `scripts/blog-shots/official.mjs`. It fills in example values only (`asha@example.com`,
    `ABCDE1234F`) and never submits anything. Re-run it when a site changes, and update the date in the caption.
  - PocketFolio itself: `scripts/blog-shots/app.mjs`, from demo data only. That means made-up people, real company
    names with made-up weights, and generic fund names, so no real fund is shown with invented returns. Never use a real
    account.
  - Drawn figures: `scripts/blog-shots/figures.mjs`.
  - All three scripts mark fields with `scripts/blog-shots/annotate.mjs`: a gold outline plus a number that matches the
    step in the post.
- **A draft's images never ship.** They are emitted only for published posts.
