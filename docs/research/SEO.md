# SEO tooling review (M25a)

Two third-party Claude Code skills were reviewed before anything was installed (plan §21.2, M25a). Both were read
from a shallow clone in a scratch folder. **Nothing from either repo was run, installed or imported.** The audit itself
runs in M25b, once every public page exists.

| | claude-seo | geo-audit-skill |
|---|---|---|
| Repo | github.com/AgricIDaniel/claude-seo (claudeseoskill.com) | github.com/seo-skills/geo-audit-skill |
| Commit reviewed | `5d7d85e` (v2.6.3) | `17fd0d2` (v1.2.1) |
| Size | 608 files: 265 Python, 228 Markdown, 24 shell, 14 PowerShell | 218 files: 124 Python, 41 Markdown, JSON, templates |
| Licence | MIT | MIT |
| Malicious code found | None | None |
| Verdict | **Not as-is.** Only a three-skill, prompt-only subset (below) | **Safe with a subset and changes** (below) |

Reviewed on 2026-11-29.

## claude-seo

**How it was read.**
- Read in full:
  - the installer and uninstaller, the hooks, the plugin manifests, the dependency files and the runtime;
  - the skills `seo`, `seo-audit`, `seo-technical`, `seo-geo`, `seo-schema`, `seo-sitemap`, `seo-page` and
    `seo-agentic`;
  - three of its 20 agents.
- The rest (about 40 scripts, 18 more skills, 17 agents' bodies, 190 test files) was checked with grep sweeps for:
  - network hosts;
  - subprocess, eval and exec;
  - environment variables and settings writes;
  - install commands;
  - hidden Unicode.

  **The subset recommended below was read in full**, a second time, before writing this.

**What installing it as-is would do:**
- **It installs globally, not per project.** `install.sh` clones the v2.6.3 tag again from GitHub, not the reviewed
  copy. It then copies 29 skills to `~/.claude/skills` and 20 agents to `~/.claude/agents`.
- **It installs a lot of software.** It creates a Python venv with about 25 packages from PyPI (range-pinned, no hash
  lock) and downloads Chromium through Playwright.
- **It hooks every edit.** A plugin install adds a hook after every Edit and Write, which runs a schema validator on
  `.html`/`.tsx` files. That covers this whole app.
- **Its audit is heavy:**
  - `/seo audit` starts 10–15 subagents, several on Opus.
  - It downloads up to 500 MiB from Common Crawl.
  - It sends the site's URL to Google PageSpeed.
  - It runs `npx lighthouse@latest` unpinned.
- **It can use your Google identity without asking.** If a gcloud credentials file exists
  (`~/.config/gcloud/application_default_credentials.json`), the orchestrator starts its Google agent on its own and
  queries Search Console and GA4 with your identity.
- **Its optional extensions are riskier still.** Some add MCP servers to `~/.claude.json` through `npx`, and some
  write API keys into `~/.claude/settings.json`, where every Claude session can see them.
- **It advertises.** A promotional footer with community links is added after most reports.
- **Its own rules conflict.** One agent says to `pip install` globally, against the skill's own rule.

**What's good:**
- The code is careful:
  - SSRF and DNS-rebinding guards;
  - list-form subprocess calls only (no shell, eval or exec);
  - Chromium sandboxed, with no persistent profile;
  - API keys redacted in errors;
  - fetched content treated as untrusted.
- There is no telemetry or update check.
- The GEO, schema and sitemap knowledge is current (2026) and sourced.

**Recommended subset**, if the owner OKs it. These are three prompt-only project skills, copied from the reviewed
commit into `.claude/skills/`:
- `seo-geo`: AI crawlers in robots.txt, llms.txt, how citable a page is;
- `seo-schema`: JSON-LD types, required properties and deprecated types;
- `seo-sitemap`: sitemap rules;
- plus their reference files and `skills/seo/references/schema-types.md`.

About 1,200 lines of Markdown in all, with no scripts, hooks, agents or tool grants. One change: remove the three
lines that call the plugin's scripts (`${CLAUDE_PLUGIN_ROOT}/scripts/claude-seo …`), which can't work in a project
skill. Our own checks (the prerender tests and the CLI below) do that job. **Leave out** the installer, the hooks, all
agents, `/seo audit`, the extensions, the Google and DataForSEO parts, and the footer.

## geo-audit-skill

**How it was read.**
- Read in full:
  - all of `src/` (every Python file, template and data file);
  - all 9 skills and their sections;
  - the manifests, the CI workflows and the tools.
- The test fixtures were skimmed and are inert. One of them deliberately contains prompt-injection test text.

**What it is.**
- Nine thin skills that drive a Python CLI, `geo`. There are no hooks, agents, MCP servers or settings changes.
- The skills do nothing without the CLI. If it's missing, they tell Claude to stop and ask the user to install it.
  They never install anything themselves.
- Dependencies: `requests`, `beautifulsoup4`, `jinja2`, and optionally Playwright. All are real packages, but there is
  no lockfile.

**Network.**
- By default it contacts only the audited site:
  - the page and same-host pages;
  - `/robots.txt` and the sitemaps listed there;
  - `/llms.txt`.
- There is no telemetry and no update check.
- **Opt-in flags send data elsewhere:**
  - `--brand` sends the brand name to Wikipedia, Wikidata, Reddit and, with a key, YouTube.
  - `--assistants` is a paid scraping API that takes a token.
- If Playwright is installed, `geo score` renders pages in Chromium, which bypasses its own private-address guard.

**Filesystem.** It keeps a history in `~/.geo` (mode 0700), including gzipped copies of every page it fetched. For us
those are public pages only.

**Fit.**
- It covers almost everything M25b checks:
  - title, description, canonical, Open Graph and Twitter tags;
  - JSON-LD for 16 types;
  - robots.txt for 16 AI crawlers, split into training and search;
  - llms.txt checking and generation;
  - how citable the content is.
- It needs no paid key for any of this.
- It refuses `file://`, so it audits a local preview (`--allow-private`) or staging.
- **Gaps and bugs:**
  - It only finds a sitemap through robots.txt. Our staging robots.txt blocks everything, so run it on a production
    build served locally.
  - It flags `WebApplication` (the FIRE page) as an unknown type.
  - `geo llmstxt --generate --out` writes its JSON envelope, not the llms.txt file.
- The skills grant unrestricted Bash while active.

**Recommended use**, if the owner OKs it:
- Install **only the CLI**, from the reviewed checkout or a pinned commit and not from PyPI. Use an isolated tool
  environment (`uv tool install <path>`), without the Playwright extra.
- **Skip its skills:** the CLI is enough, and that avoids the blanket Bash grant.
- **Never** pass `--brand` or `--assistants`.

## What the owner decides

1. **claude-seo:** install the three-skill subset above as project skills, or skip it.
2. **geo-audit-skill:** install the `geo` CLI as above for the M25b audit, or skip it.

If both are skipped, M25b audits with its own checks: the prerender tests, a structured-data validator, and Lighthouse
run locally.

Not verified:
- whether the PyPI and npm packages match the reviewed source;
- whether the GitHub tags match the reviewed commits;
- the claude-seo companion plugin `seo-cockpit`, which is on a separate branch and wasn't reviewed.

## M25b: installed, and the audit (2026-12-02)

**Owner's answers (2026-12-02):** install both, as recommended above.

- **claude-seo:** `seo-geo`, `seo-schema` and `seo-sitemap` are in `.claude/skills/`, copied from commit `5d7d85e`
  (checked out again and confirmed). All three `SKILL.md` files were read in full again before copying, and the
  reference files were scanned. The three script calls are replaced by plain instructions; what changed is listed in
  `.claude/skills/PROVENANCE.md`.
- **geo-audit-skill:** the `geo` CLI 1.2.1 is installed with `uv tool install` from a checkout of commit `17fd0d2`,
  without the Playwright extra and without its skills. `--brand` and `--assistants` were never used. Its history of
  the public pages it fetched is in `~/.geo`.

**How the audit ran:** a production build (`SITE_ENV=production`, so pages are indexable) served locally the way the
Worker serves it (`/` → `landing.html`, gzip). Three tools:
- `geo audit` (crawl of 10 pages), `geo validate` on each of the 11 public pages, `geo llmstxt`;
- Lighthouse 13.6.0, pinned (not `@latest`), mobile and desktop;
- the prerender tests (content, head tags, JSON-LD, share images, sitemap, llms.txt).

**Found and fixed:**

| Finding | Tool | Fix |
|---|---|---|
| Links inside sentences on the policy pages told apart by colour only (contrast 1.57:1 with the text) | Lighthouse accessibility | Those links are underlined |
| The landing page's LCP waited for the hero's fade-in (the wordmark became the LCP, 3.1 s on mobile) | Lighthouse performance | The hero text rises without fading: LCP 0.90 s |
| `/blog`'s first cover was lazy-loaded although it's the largest paint | Lighthouse performance | The first card loads eagerly at high priority; the top image of `/blog` and of each post is preloaded from the head |
| The publisher's `Organization` had only name, URL and logo | `geo` (schema.organization) | A description and the support address as `contactPoint` |
| The blog's description promised XIRR, overlap and FIRE posts that aren't published | review | Rewritten to match the five published guides |
| Signed-out visitors with the service worker got the app shell on `/` (and then `/login`) | headless check | `/` goes to the Worker; offline falls back to the shell |

**Results after the fixes:** Lighthouse SEO 100, accessibility 100 and best practices 100 on every public page;
performance 100 on `/`, `/fire` and the policy pages, 93–94 on the blog (the full table is in plan §21.2). `geo
validate`: the structured data on all 11 pages is valid, with no high or critical findings (schema score 94 on `/`, 90
on each post, 70–82 elsewhere). `geo llmstxt`: valid.

**Not fixed, and why:**
- **HTTPS and HSTS** (`geo` transport_security): the audit ran on local http. Production is https, but
  `staging.pocketfolio.in` sends no `Strict-Transport-Security` header. HSTS is a Cloudflare zone setting that affects
  every subdomain, so it's for M16 (hardening) with the owner's OK.
- **Authorship** (`geo` content.expertise, "no named author with a Person"): the byline "the PocketFolio team" with
  the `Organization` as author is the owner's decision (2026-12-01).
- **`/login` findings** (thin content, no structured data, no share card): it's the app's sign-in screen, `noindex`,
  not a public page.
- **No `sameAs` on `Organization`:** there are no social profiles yet (M30).
- **Answer-type schema on posts** (`geo` schema.breadth wants FAQPage or HowTo): posts already use question headings
  with the answer first. Google retired FAQ and HowTo rich results, and adding FAQPage to every post would repeat the
  page for no gain.
- **Blog LCP about 3 s on throttled mobile:** the covers are 1440 px WebP on every screen. A smaller size for phones
  (`srcset`) is a change to the blog plugin; listed under M26 "Later".
- **Freshness dates on `/`, `/fire`, `/security`** (`geo` content.freshness): the posts carry "Last checked"; the
  landing page has no date to show.

## M25b: the second full audit (2026-12-02, after the owner's landing changes)

Same method as above (production build served like the Worker, `geo` 1.2.1, Lighthouse 13.6.0), plus the
`seo-schema`, `seo-sitemap` and `seo-geo` skills, a link check of every source the posts cite, and a wording pass
over the posts, the landing page, `llms.txt` and the page metadata.

**Found and fixed:**

| Finding | Tool | Fix |
|---|---|---|
| Each blog post's body was not in `<main>` in the HTML: React's prerender outlined any finished Suspense boundary over ~12 KB, leaving a skeleton where the text belongs and the text in a hidden block at the end of the document, swapped in by an inline script. Google runs that script; GPTBot, PerplexityBot and ClaudeBot don't, so to them each post was ~1,500 characters (two headings, no sources). | `geo` (content.depth "too thin", readability, 0 outbound citations on 1,000-word posts) | `prerender(…, { progressiveChunkSize: Infinity })` in `entry-server.ts`. The CDSL post's extracted content went from 1,473 to 6,292 characters; `geo` composite 75 → 78 (content 45 → 56); the posts' "thin" and "long sentences" findings are gone. Tests: no `<template id="B:` or skeleton on any public page, and every `##` heading of each post inside `<main>` (10 failures on the old build). |
| `/fire` described only its FAQ, not the calculator | `seo-schema`, `geo` (schema.article) | A `WebApplication` (free, runs in the browser, no rating); `/fire` schema score 75 → 88 |
| The policy pages had no `<lastmod>` | `seo-sitemap` | `lastmod` = the effective date shown on the page (`NOTICE_VERSION`, 2026-11-26; the M25b edit there was styling only), with a test that the two agree |
| Gold bonds missing from "added by hand" in the parents post, the landing FAQ (and its FAQPage data), the app's `featureList` and `llms.txt` | wording pass | Listed everywhere, as in the main guide and the Add asset window |
| The holdings post called the CDSL guide "our post"; every other link says "guide" | wording pass | "Our guide to downloading a CDSL statement" |

**Checked and fine:** every UI label the posts quote exists in the app ("Add asset" … "Add holdings statement", the
seven tradebook brokers); sign-in (Google or an email link), AES-256 with a key per family, device list and key
destruction match the app and the policy pages; no misspellings in the visible text of any page (Indian English kept:
instalment, lakh, cancelled); JSON-LD on all 11 pages parses, has the required properties and absolute https URLs, no
deprecated types, no ratings; FAQPage kept (no Google rich result since May 2026, still read by AI search); sitemap:
11 URLs, all 200, canonical, indexable, no duplicates, listed in robots.txt; robots.txt allows the search and AI
crawlers and blocks only `/api/`; `llms.txt` valid; no hydration errors on the posts, `/fire` or `/`.

**Results after the fixes (final build):** Lighthouse SEO, accessibility and best practices 100 on all 11 pages;
performance 99–100 on `/` (LCP 0.90 s mobile, 0.24 s desktop, CLS 0), `/fire` and the policy pages, 92–94 on the blog
(LCP 3.0–3.4 s throttled mobile: the cover size, below; CLS 0 except 0.015 on the CDSL post, well inside "good").
Lighthouse 13's agentic-browsing category is 75 everywhere (no ARD manifest, as before). `geo audit`: 78 (citability 83,
technical 84, schema 84, content 56, platform 94); the only high findings are HTTPS on the local server and the named
author.

**Not fixed, and why:**
- **Two cited sources refused automated requests:** NSDL's FAQ moved; the owner gave the new address
  (`https://nsdl.com/faq`, 200), now in the CDSL post. INDmoney's family accounts page answers 403 (bot protection);
  the owner should open it in a browser.
- **Post titles are 72–83 characters with " · PocketFolio"**: Google cuts the brand suffix first; the question itself
  fits. The titles were tuned in M26, so they stay.
- **Dhan and Groww hints in the upload form** use shorter wording than the posts ("Statements → Holding summary" vs
  Dhan's "Journal by Dhan → Statement & Reports → Holding Summary"). The posts follow the brokers' help pages; aligning
  the in-app hints is app copy, not SEO, so it's left for a later milestone.
- The rest is as in the first audit: HTTPS/HSTS (M16), named author (owner's decision), `/login` (noindex app
  screen), `sameAs` (M30), blog cover `srcset`, freshness dates on `/`, `/fire`, `/security`.
