// Opens a website the way a customer would: the home page, then up to five pages where people ask for something.
// It only reads. It never fills in or sends a form, and never opens a private or local address.
import { checkPage, merge, pagesToOpen } from './core.mjs'

export const AGENT = 'Mozilla/5.0 (Linux; Android 15; Mobile) AppleWebKit/537.36 (compatible; AlithmSiteCheck/1.0; +https://alithm.dev/site-check)'
const MOST_BYTES = 2_000_000

export class NotAllowed extends Error {}

/** Makes a proper public web address out of what somebody typed, or says why not. */
export function publicUrl(typed) {
  let s = String(typed ?? '').trim()
  if (!s || s.length > 2000) throw new NotAllowed('Type a web address, like example.com')
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(s)) s = 'https://' + s
  let u
  try { u = new URL(s) } catch { throw new NotAllowed('That is not a web address. Try one like example.com') }
  if (!/^https?:$/.test(u.protocol)) throw new NotAllowed('Only http and https addresses can be checked')
  if (u.username || u.password) throw new NotAllowed('Leave the name and password out of the address')
  if (u.port) throw new NotAllowed('Addresses with a port number are not checked')
  const host = u.hostname.toLowerCase().replace(/\.$/, '')
  const last = host.split('.').at(-1)
  if (!host.includes('.') || host.startsWith('[') || !/^(?:[a-z]{2,}|xn--[a-z\d-]+)$/.test(last) || /^(?:local|localhost|internal|intranet|lan|home|corp|test|invalid|onion|arpa)$/.test(last)) {
    throw new NotAllowed('Only public websites can be checked')
  }
  return u
}

async function readSome(response, most = MOST_BYTES) {
  if (!response.body) return ''
  const reader = response.body.getReader(), parts = []
  let size = 0
  while (size < most) {
    const { done, value } = await reader.read()
    if (done) break
    const part = value.subarray(0, most - size)
    parts.push(part); size += part.length
  }
  reader.cancel().catch(() => {})
  const all = new Uint8Array(size)
  let at = 0
  for (const p of parts) { all.set(p, at); at += p.length }
  const type = response.headers.get('content-type') || ''
  let set = type.match(/charset=["']?([\w-]+)/i)?.[1]
  const start = new TextDecoder('latin1').decode(all.subarray(0, 2048))
  set ||= start.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] || 'utf-8'
  try { return new TextDecoder(set).decode(all) } catch { return new TextDecoder().decode(all) }
}

const host = u => u.hostname.replace(/^www\./, '')
const MOVED = new Set([301, 302, 303, 307, 308])

/** One request, following at most five redirects. Every stop has to be a public address too. With `stay`, it doesn't follow to another website. */
export async function open(address, { fetch = globalThis.fetch, method = 'GET', wait = 12_000, body = true, allow = publicUrl, stay } = {}) {
  let url = allow(address)
  const signal = AbortSignal.timeout(wait)
  for (let hop = 0; hop <= 5; hop++) {
    const r = await fetch(url.href, { method, redirect: 'manual', signal, headers: { 'user-agent': AGENT, accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': 'en-US,en;q=0.9' } })
    const to = MOVED.has(r.status) && r.headers.get('location')
    if (!to) {
      const type = r.headers.get('content-type') || ''
      const html = body && (!type || /html/i.test(type)) ? await readSome(r) : (r.body?.cancel().catch(() => {}), '')
      return { url: url.href, status: r.status, type, html }
    }
    r.body?.cancel().catch(() => {})
    url = allow(new URL(to, url).href)
    if (stay && host(url) !== stay) return { url: url.href, left: true }
  }
  throw new Error('It keeps sending visitors from one address to another')
}

// A slow or silent site is not proof of a bad certificate, so only these count as one.
const unsafe = e => /CERT|SSL|TLS|ALTNAME|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(`${e?.cause?.code || ''} ${e?.code || ''}`)

const refused = s => s === 401 || s === 403 || s === 405 || s === 406 || s === 429 || s === 503 || s === 999

/** Checks a whole small website. Returns what was opened, what was found, and what could not be looked at. */
export async function checkSite(typed, options = {}) {
  if (String(typed ?? '').length > 300) throw new NotAllowed('That address is too long. The front page is enough, like example.com')
  const allow = options.allow || publicUrl, asked = allow(typed)
  const opts = { ...options, allow }
  const found = [], opened = [], notOpened = []
  let home
  let slow = false, closed = false
  for (let go = 0; go < 2 && !home; go++) {
    try { home = await open(asked.href, opts) } catch (e) {
      if (e instanceof NotAllowed) throw e
      slow = !unsafe(e)
      closed = (e?.cause?.code || e?.code) === 'ECONNREFUSED'
      if (!slow) break
    }
  }
  // 525 and 526 are what Cloudflare answers when a site's certificate is broken.
  const noSafe = home ? home.status === 525 || home.status === 526 : !slow
  if ((noSafe || (!home && closed)) && asked.protocol === 'https:') {
    home = undefined
    try {
      home = await open(asked.href.replace(/^https:/, 'http:'), opts)
      if (noSafe && home.url.startsWith('http:')) found.push({ level: 'broken', id: 'no-https', title: 'The safe address does not work', detail: 'The secure connection fails, usually because of the certificate. Browsers show a warning or an error instead of the site.', page: home.url })
    } catch { /* reported below */ }
  }
  if (home && home.status >= 520 && home.status <= 530) home = undefined
  if (!home) return { address: asked.href, state: 'no-answer', opened, notOpened: [{ page: asked.href, why: 'no answer' }], results: [{ level: 'unsure', id: 'no-answer', title: 'The website did not answer', detail: 'It may be down, or it may block visitors like this checker. Open it on a phone, on mobile data, before you decide.', pages: [asked.href] }] }
  if (refused(home.status)) return { address: home.url, state: 'refused', opened, notOpened: [{ page: home.url, why: `answer ${home.status}` }], results: [{ level: 'unsure', id: 'refused', title: 'The website does not let this checker in', detail: 'That says nothing about the site itself. Many sites block automatic visitors.', pages: [home.url] }] }
  if (home.status >= 400) return { address: home.url, state: 'error', opened, notOpened: [{ page: home.url, why: `answer ${home.status}` }], results: [{ level: 'broken', id: 'home-error', title: asked.pathname === '/' ? 'The front page shows an error' : 'This page shows an error', detail: `It answers with error ${home.status} instead of a page.`, pages: [home.url] }] }
  if (!home.html) return { address: home.url, state: 'not-a-page', opened, notOpened: [{ page: home.url, why: 'not a web page' }], results: [{ level: 'unsure', id: 'not-a-page', title: 'That address is not a web page', detail: `It sent ${home.type || 'something without a type'}.`, pages: [home.url] }] }
  if (home.url.startsWith('http:') && !found.length) {
    // Somebody who typed http:// may still have a site that works fine with https.
    const safe = asked.protocol === 'http:' && await open(home.url.replace(/^http:/, 'https:'), { ...opts, body: false }).catch(() => null)
    if (safe && safe.status < 400 && safe.url.startsWith('https:')) found.push({ level: 'fix', id: 'no-https', title: 'The old http address doesn’t move visitors to the safe one', detail: 'The https address works. Your website host can send everybody there.', page: home.url })
    else found.push({ level: 'broken', id: 'no-https', title: 'Visitors are sent to the unsafe address', detail: 'The site opens without https. Browsers warn visitors that it is “Not secure”.', page: home.url })
  }

  const first = checkPage(home.html, home.url)
  found.push(...first.results)
  opened.push(home.url)
  const next = pagesToOpen(first.page, home.url, options.pages ?? 5)
  const looked = await Promise.all(next.map(async p => {
    try { return { p, r: await open(p.href, { ...opts, stay: host(new URL(home.url)) }) } } catch (e) { return { p, e } }
  }))
  for (const { p, r, e } of looked) {
    if (r?.left) { notOpened.push({ page: p.href, why: 'leads to another website' }); continue }
    if (e || refused(r.status) || r.status > 500) { notOpened.push({ page: p.href, why: e ? 'no answer' : `answer ${r.status}` }); continue }
    if (r.status === 404 || r.status === 410 || r.status === 500) {
      found.push({ level: 'broken', id: 'dead-page', title: 'A menu link leads to an error page', detail: `${p.text ? `“${p.text.slice(0, 60)}”` : 'A link'} leads to ${new URL(p.href).pathname}, which answers with error ${r.status}.`, page: home.url })
      continue
    }
    if (!r.html || opened.includes(r.url)) continue
    opened.push(r.url)
    found.push(...checkPage(r.html, r.url, home.url, first.asks).results)
  }
  return { address: home.url, state: 'checked', opened, notOpened, results: merge(found) }
}
