import assert from 'node:assert/strict'
import test from 'node:test'
import { checkSite, NotAllowed, open, publicUrl } from '../src/check.mjs'

const page = body => new Response(`<meta name=viewport content="width=device-width"><title>Smith Auto</title><p>${'We fix cars. '.repeat(30)}</p>${body}`, { headers: { 'content-type': 'text/html' } })
const web = pages => async (url, init) => {
  assert.equal(init.method, 'GET', 'it only ever reads')
  const p = pages[url]
  if (!p) return new Response('no', { status: 404, headers: { 'content-type': 'text/html' } })
  if (p instanceof Error) throw p
  return typeof p === 'function' ? p() : typeof p === 'string' ? page(p) : new Response(null, p)
}

test('only public addresses', () => {
  for (const ok of ['example.com', 'https://www.example.co.uk/a?b=1', 'HTTP://EXAMPLE.COM', 'münchen.de']) publicUrl(ok)
  for (const bad of ['', 'localhost', 'http://127.0.0.1', 'http://2130706433', 'http://0x7f.1', 'http://[::1]/', '10.0.0.1', 'http://169.254.169.254/latest', 'printer.local', 'x.internal', 'http://a:b@example.com', 'example.com:8080', 'file:///etc/passwd', 'ftp://example.com', 'javascript:alert(1)', 'x'.repeat(400)]) assert.throws(() => publicUrl(bad), NotAllowed, bad)
})
test('a redirect cannot lead to a private address', async () => {
  await assert.rejects(open('example.com', { fetch: web({ 'https://example.com/': { status: 302, headers: { location: 'http://169.254.169.254/' } } }) }), NotAllowed)
})
test('stops after too many redirects', async () => {
  await assert.rejects(open('example.com', { fetch: web({ 'https://example.com/': { status: 302, headers: { location: '/' } } }) }), /one address to another/)
})
test('reads the front page and the contact page, and reports a dead link', async () => {
  const r = await checkSite('smith.example.com', { fetch: web({
    'https://smith.example.com/': '<a href="/contact">Contact</a><a href="/quote">Get a quote</a>',
    'https://smith.example.com/contact': '<p>[wpforms id="7"]</p>',
  }) })
  assert.equal(r.state, 'checked')
  assert.equal(r.opened.length, 2)
  assert.deepEqual(r.results.map(x => x.id).sort(), ['dead-page', 'raw-code'])
})
test('the same problem on two pages is told once', async () => {
  const r = await checkSite('smith.example.com', { fetch: web({ 'https://smith.example.com/': '<a href="/contact">Contact</a><a href="tel:">Call</a>', 'https://smith.example.com/contact': '<a href="tel:">Call</a>' }) })
  assert.equal(r.results.length, 1)
  assert.equal(r.results[0].pages.length, 2)
})
test('a slow site is never called unsafe or broken', async () => {
  const slow = Object.assign(new Error('fetch failed'), { cause: { code: 'ETIMEDOUT' } })
  const r = await checkSite('smith.example.com', { fetch: web({ 'https://smith.example.com/': slow, 'http://smith.example.com/': 'hello' }) })
  assert.equal(r.state, 'no-answer')
  assert.ok(r.results.every(x => x.level === 'unsure'))
})
test('a broken certificate is', async () => {
  const bad = Object.assign(new Error('fetch failed'), { cause: { code: 'CERT_HAS_EXPIRED' } })
  const r = await checkSite('smith.example.com', { fetch: web({ 'https://smith.example.com/': bad, 'http://smith.example.com/': 'hello' }) })
  assert.deepEqual(r.results.map(x => x.id), ['no-https'])
})
test('a closed safe door is told as it is', async () => {
  const closed = Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } })
  const r = await checkSite('smith.example.com', { fetch: web({ 'https://smith.example.com/': closed, 'http://smith.example.com/': 'hello' }) })
  assert.deepEqual(r.results.map(x => x.title), ['Visitors are sent to the unsafe address'])
})
test('a typed http address is no proof that https is missing', async () => {
  const both = { 'http://smith.example.com/': 'hello', 'https://smith.example.com/': 'hello' }
  assert.deepEqual((await checkSite('http://smith.example.com', { fetch: web(both) })).results.map(x => x.level), ['fix'])
})
test('another website’s error, or a slow page, is not a dead link', async () => {
  const r = await checkSite('smith.example.com', { fetch: web({
    'https://smith.example.com/': '<a href="/book">Book now</a><a href="/contact">Contact</a>',
    'https://smith.example.com/book': { status: 302, headers: { location: 'https://booking.example.org/smith' } },
    'https://smith.example.com/contact': { status: 524 },
  }) })
  assert.deepEqual(r.results, [])
  assert.deepEqual(r.notOpened.map(x => x.why).sort(), ['answer 524', 'leads to another website'])
})
test('a “Contact us” link to a front page that has the form is fine', async () => {
  const r = await checkSite('smith.example.com', { fetch: web({
    'https://smith.example.com/': '<a href="/services">Services</a><form action="/send"><input name="a"><textarea name="b"></textarea></form>',
    'https://smith.example.com/services': '<a href="/">Contact us</a>',
  }) })
  assert.equal(r.opened.length, 2)
  assert.deepEqual(r.results, [])
})
test('a missing inner page is not called the front page', async () => {
  const r = await checkSite('smith.example.com/old', { fetch: web({}) })
  assert.equal(r.results[0].title, 'This page shows an error')
})
test('a site that blocks the checker is not called broken', async () => {
  const r = await checkSite('smith.example.com', { fetch: web({ 'https://smith.example.com/': { status: 403 } }) })
  assert.equal(r.state, 'refused')
  assert.ok(r.results.every(x => x.level === 'unsure'))
})
test('an endless page is cut off', async () => {
  const endless = () => new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(500_000).fill(97)) } }), { headers: { 'content-type': 'text/html' } })
  const r = await open('example.com', { fetch: web({ 'https://example.com/': endless }) })
  assert.ok(r.html.length === 2_000_000)
})
