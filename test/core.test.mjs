import assert from 'node:assert/strict'
import test from 'node:test'
import { checkPage, decode, pagesToOpen, readPage } from '../src/core.mjs'

const HOME = 'https://shop.example/'
const wrap = (body, head = '<meta name="viewport" content="width=device-width"><title>Smith Auto, Fort Worth</title>') => `<!doctype html><html><head>${head}</head><body>${body}<p>${'We fix cars and trucks. '.repeat(12)}</p></body></html>`
const ids = (body, { head, at = HOME } = {}) => checkPage(wrap(body, head), at, HOME).results.map(r => `${r.level}:${r.id}`)

const CASES = [
  ['no phone setting', '', ['broken:phone-size'], { head: '<title>Smith Auto</title>' }],
  ['one fixed width', '', ['fix:phone-size'], { head: '<title>Smith Auto</title><meta name="viewport" content="width=1024">' }],
  ['the wrong number', '<a href="tel:5122286060">512-777-1088</a>', ['broken:call-wrong']],
  ['an empty call button', '<a href="tel:">Call us</a>', ['broken:call-empty']],
  ['a plain number', '<p>Call (817) 838-2926</p>', ['fix:call-plain']],
  ['a quote button with #', '<a href="#">Get a quote</a>', ['broken:button-nowhere']],
  ['a quote button with nothing', '<a href="">Request service</a>', ['broken:button-nowhere']],
  ['a picture as the button', '<a href="#"><img src="b.png" alt="Book now"></a>', ['broken:button-nowhere']],
  ['a booking button to the front page', '<a href="/">Book an appointment</a>', ['broken:button-home']],
  ['the same from the contact page', '<a href="https://www.shop.example/index.html">Send a service request</a>', ['broken:button-home'], { at: HOME + 'contact' }],
  ['an email link with nothing', '<a href="mailto:">Email us</a>', ['broken:mail-empty']],
  ['raw code', '<p>[contact-form-7 id="1246" title="Contact form 1"]</p>', ['broken:raw-code']],
  ['a form that isn’t there', '<p>Please complete the form below.</p>', ['broken:form-missing']],
  ['a sample email', '<a href="mailto:info@mysite.com">Write to us</a>', ['broken:sample-email']],
  ['a sample address', '<p>1274 Alhambra Court, San Francisco</p>', ['broken:sample-text']],
  ['a sample number', '<a href="tel:5125550126">512-555-0126</a>', ['broken:sample-phone']],
  ['filler text', '<p>Lorem ipsum dolor sit amet</p>', ['broken:sample-text']],
  ['a form to nowhere', '<form><input name="name"><textarea name="m"></textarea></form>', ['unsure:form-nowhere']],
  ['a button to a front page that may draw a form', '<a href="/">Request a quote</a><div class="quote-form"></div>', ['unsure:button-home']],
  ['a form over http', '<form action="http://shop.example/send"><input name="a"><input name="b"></form>', ['broken:form-unsafe']],
  ['a form that opens email', '<form action="mailto:a@shop.example"><input name="a"><input name="b"></form>', ['fix:form-mail']],
  ['an email nobody can tap', '<p>Write to joe@shop.example</p>', ['fix:mail-plain']],
  ['a title that says nothing', '', ['fix:weak-title'], { head: '<title>Home</title><meta name="viewport" content="width=device-width">' }],
  ['a page drawn by scripts', '', ['unsure:drawn-later'], 'thin'],
]
for (const [name, body, want, more] of CASES) test(`finds: ${name}`, () => {
  if (more === 'thin') return assert.deepEqual(checkPage('<title>Smith Auto</title><meta name=viewport content="width=device-width"><div id=root></div><script src=a></script><script src=b></script><script src=c></script>', HOME).results.map(r => `${r.level}:${r.id}`), want)
  assert.deepEqual(ids(body, more), want)
})

const FINE = [
  ['a good call link', '<a href="tel:+1-817-838-2926">(817) 838-2926</a>'],
  ['dots and an extension', '<a href="tel:8178382926,12">817.838.2926 ext 12</a>'],
  ['a link to the form on this page', '<a href="#quote">Get a quote</a>'],
  ['the home link', '<a href="/">Home</a><a href="#">Back to top</a>'],
  ['a form with a script behind it', '<form id="contact"><input name="a"><textarea name="b"></textarea></form><script src="/send.js"></script>'],
  ['a search box', '<form role="search"><input name="s"></form>'],
  ['a booking tool', '<p>Fill out the form</p><iframe src="https://calendly.com/smith"></iframe>'],
  ['a form of payment', '<p>We take every form of payment.</p>'],
  ['a card form of payment', '<p>Use the form of payment you like.</p>'],
  ['a menu that opens', '<a href="#" aria-haspopup="true">Contact</a>'],
  ['numbers that are not phones', '<p>Part 123-456-78901, VIN 1FTFW1ET5DFC10312, 2016-2019</p>'],
  ['words inside a script', '<script>var t = "lorem ipsum [contact-form-7 id=1] info@mysite.com"</script>'],
  ['words inside a comment', '<!-- <a href="#">Get a quote</a> -->'],
]
for (const [name, body] of FINE) test(`leaves alone: ${name}`, () => assert.deepEqual(ids(body), []))

test('a button that a script opens is only a maybe', () => assert.deepEqual(ids('<a href="#" class="popup-btn">Get a quote</a>'), ['unsure:button-script']))
test('an empty button on a page with scripts is something to tap, not something broken', () => {
  for (const b of ['<a href="#">Get an estimate</a>', '<a href="tel:">Call us</a>', '<a href="mailto:">Email us</a>', '<a href="/">Book an appointment</a>']) assert.match(ids(b + '<script src="/app.js"></script>').join(), /^unsure:[a-z-]+$/)
})
test('reads messy HTML', () => {
  const p = readPage(`<TITLE>A &amp; B</TITLE><A HREF='/x?a=1&amp;b=2' class=big>Call <b>now</b></A><p>one<p>two<img src=a.png alt="x>y"><script>if (a<b) "</p>"</script><svg><title>icon</title></svg>`)
  assert.equal(p.title, 'A & B')
  assert.equal(p.links[0].href, '/x?a=1&b=2')
  assert.equal(p.links[0].text, 'Call now')
  assert.equal(p.images[0].alt, 'x>y')
  assert.doesNotMatch(p.text, /if \(a/)
})
test('broken HTML never throws and never hangs', { timeout: 5000 }, () => {
  for (const h of ['', '<', '<a', '<a href="', '<!--', '<script>', '<a '.repeat(20000), '<div>'.repeat(50000), '<a href="x">'.repeat(3000), '"'.repeat(50000), '<a b="'.repeat(5000), '[contact-form '.repeat(5000)]) checkPage(h, HOME)
})
test('a nasty big page stays fast', () => {
  for (const bit of ['<a ', '<a href="/x">One ', 'version.1.2.3.4', '[wpforms ', '<div ', '<a b="', `<a b='"`, '<div class="', '&a', '<script src="', 'a@', '(817) ', '<a href="#">Book ']) {
    const page = bit.repeat(Math.ceil(2_000_000 / bit.length)), start = performance.now()
    checkPage(page, HOME)
    assert.ok(performance.now() - start < 3000, `${bit} took ${Math.round(performance.now() - start)} ms`)
  }
})
test('a page never gives an endless list', () => assert.ok(checkPage(Array.from({ length: 500 }, (_, i) => `<a href="#">Book day ${i}</a>`).join(''), HOME).results.length <= 40))
test('one link ends where the next one starts', () => assert.deepEqual(readPage('<a href="/one">One <a href="/two">Two</a> Three').links.map(l => l.text), ['One', 'Two']))
test('opens contact and quote pages first, and stays on the site', () => {
  const p = readPage('<a href="/about">About</a><a href="/blog/1">News</a><a href="/contact-us#map">Contact</a><a href="/quote.html">Free estimate</a><a href="https://other.example/contact">Contact</a><a href="/menu.pdf">Contact</a><a href="/">Contact</a>')
  assert.deepEqual(pagesToOpen(p, HOME, 3).map(x => x.href), [HOME + 'contact-us', HOME + 'quote.html', HOME + 'about'])
})
const phonePage = body => checkPage(`<title>Ana’s Bakery, Austin</title><meta name="viewport" content="width=device-width">${body}`, 'https://example.com/').results
test('phone numbers with special dashes and spaces are numbers too', () => {
  for (const shown of ['512\u2011867\u20115309', '512\u2013867\u20135309', '(512)\u00a0867\u20115309', '512&ndash;867&ndash;5309', '512&#8209;867&#8209;5309'])
    assert.ok(phonePage(`<a href="tel:5128675308">${shown}</a>`).some(r => r.id === 'call-wrong'), shown)
  assert.ok(!phonePage('<a href="tel:+15128675309">512\u2011867\u20115309</a>').some(r => r.level === 'broken'))
})
test('a text button is checked like a call button', () => {
  assert.ok(phonePage('<a href="sms:5128675308">Text 512-867-5309</a>').some(r => r.id === 'text-wrong'))
  assert.ok(phonePage('<a href="sms:">Text us</a>').some(r => r.id === 'text-empty'))
  for (const href of ['sms:+15128675309', 'sms:5128675309?body=Hi%20there', 'sms:5128675309&body=Hi', 'sms://5128675309;body=x']) assert.ok(!phonePage(`<a href="${href}">Text 512-867-5309</a>`).some(r => r.id.startsWith('text')), href)
  assert.ok(phonePage('<a href="sms:5128675309">Text us</a> Call 512-867-5309').some(r => r.id === 'call-plain'))
})
test('an email link that writes to somebody else', () => {
  assert.ok(phonePage('<a href="mailto:old@template.net">ana@bakery.net</a>').some(r => r.id === 'mail-other'))
  for (const link of ['<a href="mailto:ANA@bakery.net?subject=Cake">ana@bakery.net</a>', '<a href="mailto:ana@bakery.net,bo@bakery.net">ana@bakery.net</a>', '<a href="mailto:ana@bakery.net">Email us</a>', '<a href="mailto:%61na@bakery.net">ana@bakery.net</a>']) assert.ok(!phonePage(link).some(r => r.id === 'mail-other'), link)
})
test('words with HTML signs in them read like on the page', () => {
  assert.equal(decode('Let&rsquo;s talk &ndash; caf&eacute; &hellip; &trade;'), 'Let’s talk – café … ™')
  assert.ok(phonePage('<p>I&rsquo;m a paragraph. Click here to add your own text.</p>').some(r => r.id === 'sample-text'))
})
