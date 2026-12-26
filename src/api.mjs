// The web side of Site Check: one address in, one answer out. Works in a Cloudflare Worker and in Node.
import { checkSite, NotAllowed } from './check.mjs'

const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })

/** @param {(request: Request) => Promise<boolean>} [mayAsk] says no when somebody asks too often */
export async function siteCheckApi(request, { fetch, mayAsk = async () => true } = {}) {
  if (request.method !== 'GET') return answer(405, { error: 'Only GET works here' })
  // Browsers always say where a request comes from. Other websites can't use this one for free.
  const from = request.headers.get('sec-fetch-site')
  if (from && from !== 'same-origin') return answer(403, { error: 'Open the Site Check page to use this' })
  const address = new URL(request.url).searchParams.get('address') || ''
  if (!await mayAsk(request)) return answer(429, { error: 'That was a lot of checks. Wait a minute and try again.' })
  try { return answer(200, await checkSite(address, { ...(fetch && { fetch }), wait: 10_000 })) } catch (e) {
    return e instanceof NotAllowed ? answer(400, { error: e.message }) : answer(502, { error: 'That website could not be checked. Try again in a minute.' })
  }
}
