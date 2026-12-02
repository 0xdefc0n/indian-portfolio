// M31: measure tokens, latency and output of Workers AI models on the synthetic portfolios.
// Start the local Worker first: `npx wrangler dev -c scripts/ai-eval/wrangler.jsonc --port 8798` (from worker/),
// then `node scripts/ai-eval/run.ts <outDir> [model…]` (MAX_TOKENS, default 4000: reasoning models need more). Writes <outDir>/results.json and one .md per answer.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const portfolios = JSON.parse(readFileSync(join(here, 'portfolios.json'), 'utf8'))
const system = readFileSync(join(here, 'prompt.md'), 'utf8')
const out = process.argv[2] ?? 'ai-eval-out'
const models = process.argv.slice(3).length ? process.argv.slice(3) : [
  '@cf/zai-org/glm-5.3',
  '@cf/openai/gpt-oss-120b',
  '@cf/qwen/qwen3.8-27b',
  '@cf/deepseek-ai/deepseek-v4.1-flash-1017',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
]
mkdirSync(out, { recursive: true })
const results: unknown[] = []
for (const model of models) {
  for (const key of ['A', 'B']) {
    const { _note, ...rest } = portfolios
    const user = 'Portfolio data (JSON):\n' + JSON.stringify(rest[key])
    const r = await fetch('http://localhost:8798', { method: 'POST', body: JSON.stringify({ model, system, user, max_tokens: Number(process.env.MAX_TOKENS ?? 4000) }) })
    const j = (await r.json()) as { text?: string; usage?: Record<string, number>; ms: number; error?: string }
    const words = j.text ? j.text.split(/\s+/).filter(Boolean).length : 0
    results.push({ model, portfolio: key, usage: j.usage, ms: j.ms, words, error: j.error })
    console.log(model, key, j.error ?? '', JSON.stringify(j.usage), j.ms + ' ms', words + ' words')
    if (j.text) writeFileSync(join(out, `${model.split('/').pop()}-${key}.md`), j.text)
  }
}
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 1))
