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
