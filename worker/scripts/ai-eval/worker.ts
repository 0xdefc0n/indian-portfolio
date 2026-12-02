// POST { model, system, user, max_tokens } → { text, usage, ms }. Local measurement helper for M31 (run.ts).
type Body = { model: string; system: string; user: string; max_tokens: number }
export default {
  async fetch(req: Request, env: { AI: { run: (m: string, i: unknown) => Promise<any> } }): Promise<Response> {
    const b = (await req.json()) as Body
    const t0 = Date.now()
    try {
      const out = await env.AI.run(b.model, {
        messages: [{ role: 'system', content: b.system }, { role: 'user', content: b.user }],
        max_tokens: b.max_tokens,
      })
      const text = out?.response ?? out?.choices?.[0]?.message?.content ?? out?.output_text ?? ''
      return Response.json({ text: typeof text === 'string' ? text : JSON.stringify(text), usage: out?.usage ?? null, ms: Date.now() - t0 })
    } catch (e) {
      return Response.json({ error: String(e).slice(0, 300), ms: Date.now() - t0 })
    }
  },
}
