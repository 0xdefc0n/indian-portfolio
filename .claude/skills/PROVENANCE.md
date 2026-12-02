# Third-party skills (M25b)

`seo-geo`, `seo-schema` and `seo-sitemap` are copied from github.com/AgricIDaniel/claude-seo at commit `5d7d85e`
(v2.6.3, MIT; each skill keeps its LICENSE.txt). Reviewed in M25a (`docs/research/SEO.md`), installed with the
owner's OK on 2026-12-02. Prompt-only: no scripts, hooks, agents or tool grants.

Changes from upstream:
- The three lines that called the plugin's scripts (`${CLAUDE_PLUGIN_ROOT}/scripts/claude-seo …`) are replaced by
  plain instructions, since a project skill can't run them.
- `skills/seo/references/schema-types.md` is copied to `seo-schema/references/` and the path updated.

The links in `seo-geo/references/google-ai-optimization-guide.md` to other upstream skills point at files that
aren't installed here; they are left as they are.
