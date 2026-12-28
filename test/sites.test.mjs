// Twelve made-up small business websites, built the way real website builders build them.
// Every fault has a harmless twin nearby. A result that matches no fault is a false alarm.
import assert from 'node:assert/strict'
import test from 'node:test'
import { checkSite } from '../src/check.mjs'
import { checkPage } from '../src/core.mjs'

const Y = new Date().getFullYear()
const VIEW = '<meta name="viewport" content="width=device-width, initial-scale=1">'
const words = text => `<p>${text.repeat(12)}</p>`
const doc = (title, body, head = '') => `<!doctype html><html><head>${VIEW}<title>${title}</title>${head}</head><body>${body}</body></html>`
const askForm = '<form action="/send" method="post"><input name="name"><input type="email" name="email"><textarea name="message"></textarea><button type="submit">Send</button></form>'
const html = (body, type = 'text/html') => () => new Response(body, { headers: { 'content-type': type } })
const moved = to => () => new Response(null, { status: 302, headers: { location: to } })
const status = n => () => new Response(null, { status: n })
const pdf = html('%PDF-1.4', 'application/pdf')

const web = (pages, asked = []) => async (url, init) => {
  assert.equal(init.method, 'GET', 'it only ever reads')
  asked.push(url)
  const p = pages[url]
  if (!p) return new Response('no', { status: 404, headers: { 'content-type': 'text/html' } })
  return typeof p === 'function' ? p() : new Response(p, { headers: { 'content-type': 'text/html' } })
}

// 1. A plumber on WordPress with Elementor
const WP = '<link rel="stylesheet" href="/wp-content/plugins/elementor/assets/css/frontend.min.css"><script src="/wp-includes/js/jquery/jquery.min.js"></script><script src="/wp-content/plugins/elementor/assets/js/frontend.min.js"></script>'
const reedMenu = '<nav class="elementor-nav-menu--main"><a href="/">Home</a><a href="/contact/">Contact</a></nav><nav class="elementor-nav-menu--dropdown" aria-hidden="true"><a href="/">Home</a><a href="/contact/">Contact</a></nav>'
const plumber = {
  'https://reed.example.com/': doc('Reed Pipe Co, Fort Worth', `${reedMenu}<a href="tel:+18175550134">(817) 555-0134</a>
    <a class="elementor-button elementor-button-link" href="javascript:void(0)"><span class="elementor-button-text">Get a free quote</span></a>
    <a class="elementor-button" href="#elementor-action%3Aaction%3Dpopup%3Aopen%26settings%3DeyJpZCI6IjEyIn0%3D">Request an estimate</a>
    <a class="elementor-button" href="tel:81755501">Call us today</a>${words('We fix pipes and drains. ')}`, WP),
  'https://reed.example.com/contact/': doc('Contact Reed Pipe Co', `${reedMenu}<p>[ninja_forms id="2"]</p><p>[1] Parts are covered [terms apply].</p>${words('We answer the same day. ')}`, WP),
}

// 2. A dentist on a Wix-like builder
const WIX = '<meta name="generator" content="Wix.com Website Builder"><script src="https://static.parastorage.com/services/a.js"></script><script src="https://static.parastorage.com/services/b.js"></script>'
const dentist = {
  'https://birch.example.com/': doc('Birch Dental', `<div id="SITE_CONTAINER"><a data-testid="linkElement" href="https://booking.example.org/birch-dental">Book online</a>
    <a data-testid="linkElement" href="https://booking.example.net/birch">Book a cleaning</a>
    <a href="mailto:your@email.com">Email the front desk</a> <a href="mailto:jo.birch@email.com">Email Dr. Birch</a>
    <p>123 Main Street, Fort Worth</p><p>Our old office at 1230 Main Street is closed.</p>${words('Gentle care for the whole family. ')}</div>`, WIX),
  'https://booking.example.org/birch-dental': status(410),
  'https://booking.example.net/birch': html('<p>Pick a time</p>'),
}

// 3. A hair salon on a Squarespace-like builder
const SQ = '<!-- This is Squarespace. --><script src="https://static1.squarespace.com/static/vta/a.js"></script><script src="https://assets.squarespace.com/universal/b.js"></script>'
const salon = {
  'https://comb.example.com/': doc('Copper Comb Salon', `<header class="header"><a href="/book" class="btn"><button>Book now</button></a></header>
    <section class="sqs-block"><h1>Welcome to {{ business_name }}</h1><button class="sqs-button-element">Book an appointment</button>
    <button data-slide="next">Book</button></section>
    <footer><a href="https://twitter.com/squarespace" aria-label="Twitter"><svg></svg></a><a href="https://www.facebook.com/coppercombsalon" aria-label="Facebook"><svg></svg></a></footer>
    ${words('Cuts and color by people who listen. ')}`, SQ),
  'https://comb.example.com/book': doc('Book at Copper Comb', `${askForm}${words('Tell us what you want done. ')}`, SQ),
}

// 4. A landscaper with plain old HTML: uppercase tags, unclosed tags, old things in comments
const fernMenu = '<P><A HREF="contact.html">Contact</A> <A HREF="/">Home</A>'
const landscaper = {
  'https://fernway.example.com/': `<HTML><HEAD>${VIEW}<TITLE>Fernway Landscaping</TITLE></HEAD><BODY>${fernMenu}
    <!-- old button: <a href="#">Get a quote</a> <a href="tel:">Call</a> -->
    <P><A HREF="">Free estimate</A>
    <P><A HREF="tel:+18175550162">+1 817 555 0162</A><P>Call (817) 555-0162
    <FORM ACTION="/search" METHOD="GET" CLASS="search"><INPUT NAME="s" TYPE="text"><INPUT TYPE="submit" VALUE="Search"></FORM>
    <P>${'Lawns, beds and trees. '.repeat(12)}<P>Copyright 2009 Fernway Landscaping</BODY></HTML>`,
  'https://fernway.example.com/contact.html': doc('Contact Fernway', `<form action="/cgi-bin/mail.pl" method="get"><input name="name"><input name="email"><textarea name="message"></textarea><input type="submit"></form>${words('Write to us about your yard. ')}<p>&copy; ${Y - 1} Fernway</p>`),
}

// 5. A bakery on one page with # anchors
const bakery = {
  'https://marigold.example.com/': doc('Marigold Bakery', `<nav><a href="#menu">Menu</a><a href="#visit">Visit us</a></nav>
    <section id="menu"><a href="/files/bread%20menu.pdf">Bread menu (PDF)</a> <a href="/files/catering.pdf">Catering menu (PDF)</a></section>
    <section id="visit"><p>Open Tue - Sat 7:00 - 15:00, Sun 8:00 - 12:00</p><img src="/sign.png" alt="Call us: (817) 555-0178">
    <a href="tel:8175550145"><img src="/phone.png" alt="Call (817) 555-0145"></a>
    <a href="mailto:marigoldbakes@gmial.com">Email us</a> <a href="mailto:marigoldorders@gmail.com">Email about orders</a></section>
    ${words('Bread from this morning. ')}`),
  'https://marigold.example.com/files/catering.pdf': pdf,
}

// 6. An electrician with a booking service in an iframe
const electrician = {
  'https://dunn.example.com/': doc('Dunn Electric', `<a href="tel:8175550123">(817) 555-0123</a> <a href="/gallery">Request a quote</a> <a href="/book">Book a visit</a> <a href="/about">About us</a>
    <p>Nights and weekends: <a href="tel:8175550188">(817) 555-0188</a></p>${words('Panels, outlets and lights. ')}<footer>Office (817) 555-0132</footer>`),
  'https://dunn.example.com/gallery': doc('Our work', `<img src="/a.jpg" alt="A new panel">${words('A panel we put in last spring. ')}`),
  'https://dunn.example.com/book': doc('Book a visit', `<iframe src="https://scheduler.example.net/embed/dunn" title="Booking"></iframe>${words('Pick a time that suits you. ')}`),
  'https://dunn.example.com/about': doc('About Dunn Electric', `<p>Fax: (817) 555-0190</p><p>License # 512-555-0107</p><p>Write to <a href="mailto:dunn.old@electric.example.net">office@dunn.example.com</a> or <a href="mailto:jobs@dunn.example.com?subject=Job">jobs@dunn.example.com</a></p>${words('Family owned. ')}`),
}

// 7. A roofer with a cookie banner
const BANNER = '<div id="cookie-banner" class="cc-window"><p>We use cookies.</p><a href="#" class="cc-btn">Accept all</a><button>Cookie settings</button></div><script src="/cookie.js"></script>'
const roofer = {
  'https://ridge.example.com/': doc('Ridgeline Roofing', `${BANNER}<a href="#" aria-label="Get a quote"><svg></svg></a> <a href="/contact">Contact</a> <a href="/about">About</a>
    <h2>Your text here</h2><p>We can print your text here on a yard sign.</p>${words('Roofs fixed before the next rain. ')}`),
  'https://ridge.example.com/contact': doc('Contact Ridgeline', `<form action="/send" method="post"><input name="name"><input name="phone"><textarea name="m"></textarea></form>${words('Tell us about the leak. ')}`),
  'https://ridge.example.com/about': doc('About Ridgeline', `${words('Twenty years on roofs. ')}<p>&copy; ${Y} Company Name</p>`),
}

// 8. A car repair shop with a base address, ../ links and links with spaces
const auto = {
  'https://pelham.example.com/': doc('Pelham Auto', `<a href="services/">Our services</a> <a href="our%20team.html">About the team</a> <a href="contact us.html">Contact</a>
    <a href="tel:1-800-FLOWERS">1-800-FLOWERS</a> <a href="tel:1-800-TAXICAB">Call a ride</a> <a href="tel:+1-817-555-0171,4">817-555-0171 ext. 4</a> <a href="tel:817-555-0171x12">Parts desk</a>
    <a href="tel:call-now">Call the shop</a> <p>International: +1 (817) 555-0171</p>${words('Brakes, oil and tires. ')}`, '<base href="https://pelham.example.com/">'),
  'https://pelham.example.com/services/': doc('Services', `<a href="../old-quote.html">Get a quote</a> <a href="../contact us.html">Contact us</a>${words('We do brakes and tires. ')}`),
  'https://pelham.example.com/our%20team.html': doc('The team', `<form action="https://forms.example.net/f/1" method="post"><input name="a"><textarea name="b"></textarea><button>Send</button></form>${words('Three mechanics. ')}`),
  'https://pelham.example.com/contact%20us.html': doc('Contact us', `<form action="http://pelham.example.com/mail" method="post"><input name="a"><textarea name="b"></textarea><input type="image" src="/go.png"></form>${words('Ask about a repair. ')}`),
}

// 9. A cleaning service on a fresh WordPress
const cleaner = {
  'https://broom.example.com/': doc('Bright Broom &#8211; Just another WordPress site', `<h2 class="entry-title"><a href="/hello-world/">Hello world!</a></h2>
    <p>Say hello to a clean world! We are not just another cleaning company.</p><p>Nan brings naan on Fridays.</p><p>Prices from <span class="price">$NaN</span></p>
    <a href="/quote/">Get a quote</a>${words('Homes and offices. ')}`, WP),
  'https://broom.example.com/hello-world/': doc('Hello world!', words('Welcome to WordPress. ')),
  'https://broom.example.com/quote/': doc('Get a quote', `<form action="/send" method="post"><label>Your business name</label><input name="company"><p>Company Name</p><input name="co"><textarea name="m" placeholder="Your text here"></textarea><button>Send</button></form>${words('Tell us the size of the place. ')}<p>Copyright ${Y - 1} Bright Broom</p>`, WP),
}

// 10. A dog groomer: a contact page in frames, a booking address that goes in circles
const groomer = {
  'https://tail.example.com/': doc('Wagging Tail Grooming', `<a href="/contact">Contact</a> <a href="/book">Book a bath</a> <a href="/visit">Visit us</a>
    <a href="mailto:"><img src="/envelope.png" alt="paws"></a> <a href="mailto:?subject=Look%20at%20this&body=https%3A%2F%2Ftail.example.com">Share by email</a>${words('Baths, trims and nails. ')}`),
  'https://tail.example.com/contact': `<html><head>${VIEW}<title>Contact</title></head><frameset rows="80,*"><frame src="top.html"><frame src="main.html"></frameset></html>`,
  'https://tail.example.com/book': moved('/book/'),
  'https://tail.example.com/book/': moved('/book'),
  'https://tail.example.com/visit': moved('/visit-us'),
  'https://tail.example.com/visit-us': doc('Visit us', words('We are next to the park. ')),
}

// 11. A florist: a picture as the button, a page drawn by one script, a wrong letter set
const accents = doc('Our care tips', words('Roses don’t like heat. Café hours change. '))
const florist = {
  'https://poppy.example.com/': doc('Poppy and Stem', `<a href="/order"><img src="/b.png" alt="Book now"></a> <a href="/book">Book a wedding visit</a> <a href="/tips">Care tips</a> <a href="/prices">Prices</a> <a href="/thanks">Our thanks</a>${words('Flowers cut this week. ')}`),
  'https://poppy.example.com/book': '<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>Book</title></head><body><div id="root"></div><script type="module" src="/assets/index.js"></script></body></html>',
  'https://poppy.example.com/tips': html(accents, 'text/html; charset=windows-1252'),
  'https://poppy.example.com/prices': html(Buffer.from(doc('Prices', words('Bouquets for the café, señora. ')), 'latin1'), 'text/html; charset=iso-8859-1'),
  'https://poppy.example.com/thanks': doc('Thanks', '<p>Thank you.</p><a href="/">Back home</a><script src="https://stats.example.net/s.js"></script>'),
}

// 12. A house painter with a hand made quote form
const painter = {
  'https://oakes.example.com/': doc('Oakes Painting', `<form class="search" role="search" action="/search"><input type="search" name="q"><button>Go</button></form>
    <p>Fill out the form below.</p> <a href="tel:817555012233">Call Oakes</a> <a href="/quote">Get a quote</a>
    <p>Office <a href="tel:8175550156">(817) 555-0156</a></p>${words('Inside and outside painting. ')}`),
  'https://oakes.example.com/quote': doc('Quote', `<p>Please complete the form below.</p><form action="/send" method="post"><input name="name"><input name="phone">
    <input name="ref" required style="display:none"><input type="hidden" name="page" required><input name="website" class="hp" style="display: none"><input type="email" name="email" placeholder="your@email.com"><button>Send</button></form>${words('Tell us which rooms. ')}`),
}

// [what is wrong, level:id it should be told as, words that show it is this one]
export const SITES = [
  ['Plumber, WordPress + Elementor', 'https://reed.example.com/', plumber, [
    ['quote button javascript:void(0)', 'unsure:button-nowhere', /free quote/],
    ['tel: with too few digits', 'broken:call-length', /81755501/],
    ['[ninja_forms] shortcode', 'broken:raw-code', /ninja_forms/],
  ]],
  ['Dentist, Wix-like', 'https://birch.example.com/', dentist, [
    ['booking service address is gone (410)', 'broken:booking-gone', /Book online/],
    ['your@email.com left in', 'broken:sample-email', /your@email\.com/],
    ['123 Main Street left in', 'unsure:sample-address', /123 Main/],
  ]],
  ['Hair salon, Squarespace-like', 'https://comb.example.com/', salon, [
    ['{{variables}} showing', 'unsure:template-code', /business_name/],
    ['<button> with no type and no script', 'unsure:button-dead', /Book an appointment/],
    ['placeholder social link', 'fix:social', /twitter\.com/],
  ]],
  ['Landscaper, old HTML', 'https://fernway.example.com/', landscaper, [
    ['empty estimate link', 'broken:button-nowhere', /Free estimate/],
    ['method="get" with personal data', 'fix:form-get', /address bar/],
    ['copyright year long past', 'fix:old-year', /2009/],
  ]],
  ['Bakery, one page', 'https://marigold.example.com/', bakery, [
    ['gmial.com', 'broken:mail-typo', /gmial/],
    ['number only in a picture', 'fix:call-picture', /555-0178/],
    ['PDF menu link is dead', 'broken:dead-page', /Bread menu/],
  ]],
  ['Electrician, iframe booking', 'https://dunn.example.com/', electrician, [
    ['two almost equal numbers', 'unsure:numbers-alike', /555-0123.*555-0132|555-0132.*555-0123/],
    ['quote button to a page with no way to ask', 'unsure:button-no-way', /gallery/],
    ['email link writes elsewhere', 'fix:mail-other', /dunn\.old/],
  ]],
  ['Roofer, cookie banner', 'https://ridge.example.com/', roofer, [
    ['aria-label only button to #', 'unsure:button-nowhere', /Get a quote/],
    ['form with no send button', 'broken:form-no-send', /send button/],
    ['“Your text here” / “Company Name”', 'broken:sample-text', /template text/],
  ]],
  ['Car repair, base + ../ links', 'https://pelham.example.com/', auto, [
    ['tel: with only words', 'broken:call-empty', /Call the shop/],
    ['quote link to a 404 from an inner page', 'broken:dead-page', /old-quote/],
    ['form sends over http', 'broken:form-unsafe', /protection|warns/],
  ]],
  ['Cleaner, new WordPress', 'https://broom.example.com/', cleaner, [
    ['“Just another WordPress site”', 'fix:wp-tagline', /WordPress/],
    ['“Hello world!” post', 'fix:hello-world', /Hello world/],
    ['NaN showing', 'unsure:code-word', /NaN/],
  ]],
  ['Dog groomer, frames + loop', 'https://tail.example.com/', groomer, [
    ['page in frames', 'unsure:framed', /frames/],
    ['booking link in a redirect loop', 'unsure:loop', /\/book/],
    ['mailto: empty on a picture', 'broken:mail-empty', /paws/],
  ]],
  ['Florist, script page + charset', 'https://poppy.example.com/', florist, [
    ['picture button to a 404', 'broken:dead-page', /Book now/],
    ['page drawn by one script', 'unsure:drawn-later', /scripts|words/],
    ['wrong charset', 'fix:charset', /odd signs|letters/],
  ]],
  ['Painter, hand made form', 'https://oakes.example.com/', painter, [
    ['tel: with too many digits', 'broken:call-length', /817555012233/],
    ['form promised, only a search box', 'broken:form-missing', /Fill out the form/],
    ['required field that is hidden', 'broken:form-hidden', /hidden/],
  ]],
]

/** Which faults were named, and which results match no fault. */
export async function score(address, pages, faults, asked) {
  const r = await checkSite(address, { fetch: web(pages, asked) })
  // Every made-up number here is a 555-01xx one, which the sample number rule names on purpose. It is set aside.
  const left = r.results.filter(x => x.id !== 'sample-phone')
  const found = faults.map(([, id, look]) => {
    const at = left.findIndex(x => `${x.level}:${x.id}` === id && look.test(`${x.title} ${x.detail} ${x.pages.join(' ')}`))
    return at >= 0 && !!left.splice(at, 1)
  })
  return { found, extra: left.map(x => `${x.level}:${x.id} ${x.detail}`) }
}

for (const [name, address, pages, faults] of SITES) test(`site: ${name}`, async () => {
  const { found, extra } = await score(address, pages, faults)
  assert.deepEqual({ missed: faults.filter((f, i) => !found[i]).map(f => f[0]), extra }, { missed: [], extra: [] })
})

const phoneHead = `${VIEW}<title>Ana’s Bakery, Austin</title>`
const told = body => checkPage(`${phoneHead}<body>${body}${words('We bake bread. ')}`, 'https://shop.example.com/').results.map(r => `${r.level}:${r.id}`)

test('numbers that dial fine stay quiet', () => {
  for (const href of ['tel:911', 'tel:+44 20 7946 0958', 'tel:02079460958', 'tel:0011442079460958', 'tel:+1 (817) 838-2926', 'tel:18178382926', 'tel://8178382926', 'tel:817-838-2926;ext=12', 'tel:817-838-2926%20ext.%2012', 'tel:8178382926p12', 'tel:1-800-GOT-JUNK', 'tel:1-800-CONTACTS', 'tel:512-GET-HELP', 'tel:*67']) assert.deepEqual(told(`<a href="${href}">Call us</a>`), [], href)
})
test('a number with no area code is only something to tap', () => assert.deepEqual(told('<a href="tel:838-2926">Call us</a>'), ['unsure:call-length']))
test('an odd length on a page with no US number is only something to tap', () => assert.deepEqual(told('<a href="tel:912345678">Llamar</a>'), ['unsure:call-length']))
test('text that only looks left over stays quiet', () => {
  for (const body of ['<p>Company Name</p>', '<label>Your company name</label>', '<p>Licensed and insured. Call <a href="tel:8178382926">817-838-2926</a></p>', '<p>Muscle tone can be undefined.</p>', '<p>&copy; 1998&ndash;' + Y + ' Smith</p>', '<p>Visit 1234 Main Street</p>', '<a href="https://www.facebook.com/profile.php?id=1">Facebook</a>', '<a href="https://www.facebook.com/sharer/sharer.php?u=x">Share</a>', '<a href="mailto:pat@email.com">Write</a>', '<p>[Now hiring] [see page 2]</p>', '<p>&copy; 2015 - <span id="year"></span> Smith</p>', '<p>&copy; 2015-</p><p>All rights reserved</p>', '<p>Office 817-838-2926, shop 817-838-2927</p><a href="tel:8178382926">Call</a>', '<a href="tel:#">Menu</a>']) assert.deepEqual(told(body), [], body)
})
test('buttons that a browser or a script can work stay quiet', () => {
  for (const body of ['<button onclick="book()">Book now</button>', '<form action="/s" method="post"><input name="a"><input name="b"><button>Request a quote</button></form>', '<button popovertarget="q">Get a quote</button>', '<button form="f">Book now</button>', '<a href="javascript:openBooking()">Book now</a>', '<a name="book">Book now</a>']) assert.deepEqual(told(body), [], body)
  assert.deepEqual(told('<div onclick="go()"><button>Book now</button></div>'), ['unsure:button-dead'])
  assert.deepEqual(told('<button>Book now</button>'), ['broken:button-dead'])
  assert.deepEqual(told('<a class="elementor-button">Book now</a>'), ['broken:button-nowhere'])
})
test('forms that can be sent stay quiet', () => {
  for (const body of [
    '<form id="q" action="/s" method="post"><input name="a"><input name="b"></form><button form="q">Send</button>',
    '<form action="/s" method="post" novalidate><input name="a" required hidden><input name="b"><input type="submit"></form>',
    '<form action="/s"><input name="a"><input name="b"><button>Go</button></form>',
    '<form action="/s" method="post"><input name="a"><input name="b">',
    '<form action="/s"><input name="a"><textarea name="b"></textarea></form>',
  ]) assert.deepEqual(told(body), [], body)
})

test('a short page with a counter script is not called script-built', () => assert.deepEqual(checkPage(`${phoneHead}<p>Thank you, we got your note and will write back soon.</p><script src=a></script>`, 'https://shop.example.com/thanks').results, []))
test('a button that can’t send is not a send button', () => assert.deepEqual(told('<form action="/s"><input name="a"><input name="b"><button type="button">Send</button></form>'), ['broken:form-no-send']))

const ask = async (home, more = {}, options = {}) => {
  const asked = [], r = await checkSite('smith.example.com', { fetch: web({ 'https://smith.example.com/': doc('Smith', home + words('We fix cars. ')), ...more }, asked), ...options })
  return { r, asked }
}
const five = ['a', 'b', 'c', 'd', 'e'].map(p => `<a href="/${p}">About ${p}</a>`).join('')
const fivePages = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map(p => [`https://smith.example.com/${p}`, doc(p, words('Words. '))]))

test('booking links add at most four requests, redirects counted', async () => {
  const many = Array.from({ length: 12 }, (_, i) => `<a href="https://book${i}.example.net/x">Book now</a>`).join('')
  assert.equal((await ask(five + many, fivePages)).asked.length, 10)
  const circles = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`https://book${i}.example.net/x`, moved('/x')]))
  assert.equal((await ask(five + many, { ...fivePages, ...circles })).asked.length, 10)
  assert.equal((await ask(many, {}, { pages: 0 })).asked.length, 1)
})
test('a booking link to a private address is never asked for', async () => {
  const { asked, r } = await ask('<a href="http://169.254.169.254/x">Book now</a><a href="https://printer.local/x">Get a quote</a>')
  assert.deepEqual(asked, ['https://smith.example.com/'])
  assert.deepEqual(r.results, [])
})
test('a booking service that blocks or stalls is not called gone', async () => {
  for (const answer of [status(403), status(429), status(500), status(503), () => { throw new Error('no answer') }]) {
    assert.deepEqual((await ask('<a href="https://book.example.net/x">Book now</a>', { 'https://book.example.net/x': answer })).r.results, [])
  }
})
test('the same address with and without a slash is one page', async () => {
  const { asked } = await ask('<a href="/contact">Contact</a><a href="/contact/">Contact</a><a href="/cdn-cgi/l/email-protection">[email&#160;protected]</a>')
  assert.equal(asked.length, 2)
})
test('a front page that redirects in circles is told as that', async () => {
  const r = await checkSite('smith.example.com', { fetch: web({ 'https://smith.example.com/': moved('/') }) })
  assert.deepEqual(r.results.map(x => `${x.level}:${x.id}`), ['unsure:loop'])
})

// Found on real websites on Dec 28, 2026.
const quiet = (what, body) => test(`${what} is left alone`, () => assert.deepEqual(told(body), []))
quiet('a form whose button is run by a script', '<script src="/a.js"></script><form><input name="zip"><input name="service"><button type="button">Search</button></form>')
quiet('a question in a list of answers', '<a href="#">What is an estimate?</a><a href="#">Do I need an appointment?</a>')
quiet('a shop with round numbers for its branches', '<a href="tel:8175554100">(817) 555-4100</a><a href="tel:8175554200">(817) 555-4200</a>')
quiet('a list of many branches', Array.from({ length: 8 }, (_, i) => `<a href="tel:817838${2926 + i * 30}">(817) 838-${2926 + i * 30}</a>`).join(''))
test('a button that ends with a question mark is still a button', () => assert.deepEqual(told('<a href="#">Need a quote?</a>'), ['broken:button-nowhere']))
