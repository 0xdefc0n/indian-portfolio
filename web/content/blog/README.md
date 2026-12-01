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
- Screenshots, if any, use demo data only.
