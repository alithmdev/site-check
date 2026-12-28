// Reads the HTML of a small business website and says, in plain words, what is broken for a customer.
// Pure functions: no network, no dependencies. It runs the same in Node, in a browser and in a Cloudflare Worker.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const HIDDEN = new Set(['script', 'style', 'template', 'noscript', 'svg'])
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·', eacute: 'é', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', ouml: 'ö', auml: 'ä', ccedil: 'ç', shy: '', zwnj: '' }

export const decode = (s = '') => !s.includes('&') ? s : s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, code) => {
  if (code[0] !== '#') return NAMED[code.toLowerCase()] ?? all
  const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1))
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
})

const squash = s => s.replace(/\s+/g, ' ').trim()

function attributes(raw) {
  const found = {}
  if (raw.length > 20_000) raw = raw.slice(0, 20_000)
  for (const m of raw.matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const name = m[1].toLowerCase()
    if (!(name in found)) found[name] = decode(m[2] ?? m[3] ?? m[4] ?? '')
  }
  return found
}

/** Turns HTML into the few things the checks need. Broken HTML is fine, it never throws. */
export function readPage(html) {
  const page = { title: '', description: '', viewport: null, links: [], buttons: [], forms: [], images: [], frames: [], scripts: 0, clicks: false, tool: false, framed: false, text: '', base: '', sendFor: new Set() }
  const text = [], open = []
  let form = null, titleParts = null
  const token = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][\w:-]*)|[^<]+|</gi
  let m, quotes = true
  while ((m = token.exec(html))) {
    if (m[0].startsWith('<!--')) continue
    if (m[2]) {
      // Finds the end of the tag, past any “>” inside quotes. One quote that never closes, and quotes stop counting: that keeps nasty pages fast.
      let end = token.lastIndex, inside = ''
      for (; quotes && end < html.length; end++) {
        const c = html[end]
        if (inside) { if (c === inside) inside = '' } else if (c === '"' || c === "'") inside = c
        else if (c === '>') break
      }
      if (!quotes || end >= html.length) { quotes = false; end = html.indexOf('>', token.lastIndex) }
      if (end < 0) break
      m[3] = html.slice(token.lastIndex, end)
      token.lastIndex = end + 1
    }
    const tag = m[2]?.toLowerCase()
    if (!tag) {
      const words = decode(m[0])
      if (titleParts) titleParts.push(words)
      else { text.push(words); for (const o of open) o.words.push(words) }
      continue
    }
    if (m[1]) {
      if (tag === 'title' && titleParts) { page.title ||= squash(titleParts.join('')); titleParts = null }
      if (tag === 'form' && form) { form.closed = true; form = null }
      const at = open.findLastIndex(o => o.tag === tag)
      if (at >= 0) open.splice(at, 1)
      if (/^(p|div|li|h\d|td|tr|section|header|footer|ul|address)$/.test(tag)) text.push('\n')
      continue
    }
    // Enough links to judge a page. The rest is only words.
    if ((tag === 'a' || tag === 'button') && page.links.length + page.buttons.length >= 3000) { const at = open.findIndex(o => o.tag === tag); if (at >= 0) open.splice(at, 1); continue }
    const a = attributes(m[3])
    if (a.onclick !== undefined) { page.clicks = true; if (form) form.clicks = true }
    // What a browser sends a form with.
    if ((tag === 'button' && !/^(button|reset)$/i.test(a.type || '')) || (tag === 'input' && /^(submit|image)$/i.test(a.type || ''))) {
      if (a.form) page.sendFor.add(a.form)
      else if (form) form.send = true
    } else if (form && (tag === 'button' || (tag === 'input' && /^(button|reset)$/i.test(a.type || '')))) form.dud = true
    if (HIDDEN.has(tag)) {
      if (tag === 'script') { page.scripts++; if (FORM_TOOL.test(a.src || '')) page.tool = true }
      if (!m[3].endsWith('/')) {
        const end = new RegExp(`</${tag}\\s*>`, 'gi')
        end.lastIndex = token.lastIndex
        const e = end.exec(html)
        token.lastIndex = e ? end.lastIndex : html.length
      }
      continue
    }
    if (tag === 'title' && !page.title && !open.length) titleParts = []
    else if (tag === 'base') page.base ||= a.href || ''
    else if (tag === 'meta') {
      const name = (a.name || a.property || '').toLowerCase()
      if (name === 'viewport') page.viewport = a.content ?? ''
      if (name === 'description') page.description ||= a.content || ''
    } else if (tag === 'img') {
      page.images.push({ src: a.src || '', alt: a.alt, inLink: open.some(o => o.tag === 'a') })
      for (const o of open) o.words.push(` ${a.alt || ''} `)
    } else if (tag === 'iframe') page.frames.push(a.src || a['data-src'] || '')
    else if (tag === 'frameset') page.framed = true
    else if (tag === 'form') page.forms.push(form = { action: a.action, method: (a.method || 'get').toLowerCase(), attrs: a, fields: [] })
    else if (/^(input|select|textarea)$/.test(tag)) {
      const type = (a.type || tag).toLowerCase()
      if (form && !/^(hidden|submit|button|image|reset)$/.test(type)) // A box that has to be filled in but can't be seen stops the whole form. Ticks and files can be filled by their label.
      if (form && !/^(hidden|submit|button|image|reset)$/.test(type)) form.fields.push({ type, name: `${a.name || ''} ${a.placeholder || ''} ${a.id || ''}`, stuck: a.required !== undefined && !/^(radio|checkbox|file)$/.test(type) && (a.hidden !== undefined || /display\s*:\s*none/i.test(a.style || '')) })
    }
    else if (/^(div|section|span)$/.test(tag) && !page.tool) page.tool = Object.entries(a).some(([k, v]) => /^(id|class|data-)/.test(k) && /form|calendly|booking|schedul|appointment/i.test(v))
    if (tag === 'a' || tag === 'button') {
      const before = open.findIndex(o => o.tag === tag)
      if (before >= 0) open.splice(before, 1)
      const item = { tag, href: a.href, attrs: a, words: [], inForm: !!form, inLink: open.some(o => o.tag === 'a') }
      ;(tag === 'a' ? page.links : page.buttons).push(item)
      open.push(item)
      if (a['aria-label']) item.label = a['aria-label']
    }
    if (tag === 'br' || (!VOID.has(tag) && /^(p|div|li|h\d|td|section|header|footer|address)$/.test(tag))) text.push('\n')
  }
  for (const item of [...page.links, ...page.buttons]) item.text = squash(item.words.join('')) || squash(item.label || '')
  page.text = text.join('').replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\n ]*/g, '\n').trim()
  return page
}

// US and Canadian numbers only. Anything longer than ten digits must start with the country code 1.
const PHONE = /(?<![\d.\-/#=])(?:\+?1[\s.\-‐‑–]?)?(?:\(\d{3}\)\s?|\d{3}[\s.\-‐‑–])\d{3}[\s.\-‐‑–]\d{4}(?![\d\-])/g
const MAIL = /\b[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,5}\b/
export const digits = s => { const d = String(s).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d }
const pretty = d => d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d

// “What is an estimate?” opens an answer. “Need a quote?” is a button.
const QUESTION = /^(?:what|how|why|when|where|who|which|do|does|can|is|are|will|should)\b.*\?$/i
const ASK = /\b(quote|estimate|appointment|book|booking|schedule|request|contact|get started|call|reserve|message us|email us)\b/i
// Buttons that promise a way to ask or book.
export const WANTS = /\b(?:quote|estimate|appointment|booking|reservations?|reserve|book (?:now|online|today|a|an|your|us)|request (?:a|an|service)|schedule (?:a|an|your|now|service|online|today))\b|^book$/i
// email.com is a real mail service, so only the words builders put in front of it count there.
const SAMPLE_EMAIL = /\b(?:info@mysite\.com|[\w.]{1,64}@(?:example|yourdomain|yoursite|yourcompany|mysite|domain)\.(?:com|org|net)|(?<![\w.+-])(?:you|your|name|yourname|youremail|email|user|info|example|someone)@email\.com|(?:yourname|youremail|your-email)@[\w-]{1,63}\.com)\b/i
const MAIL_TYPO = /\b[\w.+-]{1,64}@(?:(?:gmial|gmai|gmal|gmil|gamil|gmaill|gmali|yahooo|yaho|hotmial|hotmal|hotmil|outlok|outloook|iclod)\.com|(?:gmail|yahoo|hotmail|outlook|aol|icloud)\.(?:con|cmo|ocm|comm))(?![\w-]|\.\w)/i
const SAMPLE_WORDS = [
  [/lorem ipsum/i, 'filler text (“lorem ipsum”)'],
  [/1274 Alhambra/i, 'the website builder’s sample address'],
  [/500 Terry (?:A\.? )?Francois/i, 'the website builder’s sample address'],
  [/\b(?:your (?:business|company) name here|add your text here|click here to edit|i['’]m a paragraph|this is a sample page)\b/i, 'template text nobody replaced'],
  // On its own, “Company name” is the label of a box in a form.
  [/(?:\bwelcome to|©|\bcopyright)\s*(?:\d{4}\s*)?(?:your )?(?:business|company) name\b|^your text here[.!]?$/im, 'template text nobody replaced'],
]
const SHORTCODE = /\[(?:(?:contact-form(?:-7)?|si-contact-form|gravityform|wpforms|ninja_forms?|formidable|caldera_form|fluentform|metform|rev_slider|vc_row|et_pb_section|elementor-template)\b|[a-z]{1,20}(?:[_-][a-z\d]{1,20}){1,4}\s{1,3}[a-z_]{1,30}=["'“”″’])[^[\]]{0,300}\]/i
const TEMPLATE_CODE = /\{\{ ?[a-z_][\w.]{0,40} ?\}\}/i
// Capital letters matter here: Nan is a name and “undefined” is a word.
const CODE_WORD = /(?:\$|©\s?)(?:NaN|undefined)\b|(?<![\w'’.-])NaN(?![\w'’-])|^undefined(?: undefined)*$/m
const COPYRIGHT = /(?:©|\bcopyright\b)[\s©]{0,4}(?:(?:19|20)\d\d\s*[-–—,]\s*)?((?:19|20)\d\d)(?!\d)(?!\s*[-–—])/gi
const EMPTY_SOCIAL = /^https?:\/\/(?:www\.)?(?:facebook|twitter|x|instagram|youtube|linkedin|tiktok|yelp)\.com(?:\/(?:user\/|company\/)?(?:wix|squarespace|wordpress|godaddy))?\/?(?:$|[?#])/i
const ODD_LETTERS = /â€[™œ“”¦¢˜]|Ã[©¨±¼¶¡³]|\uFFFD/g
// A number with one of these in front of it is not one to call.
const NOT_TO_CALL = /(?<!(?:phone|call|tel)\s{0,3}(?:\/|&|or|and)\s{0,3})(?:\bfax|\bf(?=\s?[:.])|\blic(?:ense|ence)?|\bpermit|\bregistration|\breg)(?:\s?(?:number|no|#))?[\s:.#-]{0,4}$/i
// A page that says there is a form, without the odd "form of payment".
const PROMISES_FORM = /\b(?:(?:fill(?:ing)? (?:out|in)|complet(?:e|ing)|use|submit) (?:the|our|this) (?:\w+ ){0,3}form(?! of\b)|form below)\b/i
// Tools that draw a form or a booking calendar after the page has loaded.
const FORM_TOOL = /form|calendly|acuity|squareup|setmore|booksy|jotform|typeform|hubspot|tekmetric|shopmonkey|shopgenie|autoops|mechanicnet|kukui|steercrm|appointment|schedul|booking|widget/i

const callable = text => [...text.matchAll(PHONE)].filter(m => !NOT_TO_CALL.test(text.slice(Math.max(0, m.index - 30), m.index)) && !/^\s{0,3}[([]?fax\b/i.test(text.slice(m.index + m[0].length, m.index + m[0].length + 8))).map(m => digits(m[0]))

const KEYS = ['abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz']
/** What a phone dials for a tel: link. `ok` is false when the count of digits can't be right. */
function dial(href) {
  const s = decodeURIComponent0(href).replace(/^\s*tel:\/*/i, '').split(/[,;]/)[0].replace(/([\d).\s-])\s*(?:extension|ext\.?|x|p|w|#)\s*[.:=#]?\s*\d{1,6}\s*$/i, '$1').trim()
  if (/^[*#]/.test(s)) return { to: s, ok: true }
  if (!/\d/.test(s) || /x{3}/i.test(s)) return { to: '', ok: false }
  // 1-800-FLOWERS: letters stand for the keys they are printed on.
  const keyed = s.replace(/[a-z]/gi, c => KEYS.findIndex(k => k.includes(c.toLowerCase())) + 2)
  const long = keyed.replace(/\D/g, '').replace(/^1/, '')
  if (keyed !== s && /^8(00|33|44|55|66|77|88)/.test(long) && long.length >= 10) return { to: long.slice(0, 10), ok: true }
  const to = digits(keyed)
  // Numbers written the way another country writes them, and short codes like 911, are left alone.
  return { to, ok: to.length === 10 || /^\+(?!1)|^0/.test(s) || /^(?:[2-9]11|988)$/.test(to) }
}

// One digit different, or two neighbors swapped. That is how typing mistakes look.
// Two numbers right after each other are normal: businesses get their lines that way.
function almost(a, b) {
  if (a.length !== 10 || b.length !== 10 || Math.abs(a - b) === 1 || (a.endsWith('00') && b.endsWith('00'))) return false
  const at = [...a].flatMap((c, i) => c === b[i] ? [] : [i])
  return at.length === 1 || (at.length === 2 && at[1] === at[0] + 1 && a[at[0]] === b[at[1]] && a[at[1]] === b[at[0]])
}

const clip = (s, n = 70) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s
const named = item => item.text ? `“${clip(item.text)}”` : 'a link with no words'

export function toUrl(href, from) { try { return new URL(href, from) } catch { return null } }
export const bare = u => u.hostname.replace(/^www\./, '') + (u.pathname.replace(/\/(index\.\w+)?$/, '') || '/')
export const sameSite = (a, b) => a.hostname.replace(/^www\./, '') === b.hostname.replace(/^www\./, '')

/**
 * Checks one page.
 * @returns {{level:'broken'|'fix'|'unsure', id:string, title:string, detail:string, page:string}[]}
 */
export function checkPage(html, address, home = address, homeAsks = 'no') {
  const url = new URL(address), page = readPage(html), out = [], told = new Set()
  const from = toUrl(page.base || '', url) || url
  const add = (level, id, title, detail) => { const key = id + detail; if (!told.has(key) && out.length < 40) { told.add(key); out.push({ level, id, title, detail, page: url.href }) } }
  const homeUrl = new URL(home), onHome = bare(url) === bare(homeUrl)
  const thin = page.text.length < 200 && (page.scripts > 2 || (page.scripts > 0 && !page.links.length && page.text.length < 40))
  if (thin) add('unsure', 'drawn-later', 'This page is built by scripts after it loads', 'Almost no words are in the page itself, so most checks could not look at it. Open it on a phone and tap every button once.')

  // Can somebody ask for something on this page? “maybe” when a script could draw the form.
  const real = page.forms.filter(isContactForm)
  const tools = page.tool || page.frames.some(f => f && !/youtube|vimeo|google\.[a-z.]+\/maps|googletagmanager|facebook\.com\/plugins/i.test(f))
  if (page.framed) add('unsure', 'framed', 'This page is shown in frames', 'The checker can’t see inside them. Open it on a phone and tap every button once.')
  const asks = real.length ? 'yes' : tools || thin || page.framed ? 'maybe' : 'no', frontAsks = onHome ? asks : homeAsks

  // A script can give any link a job after the page loads. So on a page with scripts, an empty link is something to tap, not something broken.
  const scripts = page.scripts || page.clicks
  const nowhere = (id, title, detail) => scripts ? add('unsure', id, 'Tap this one yourself', `${detail} A script may still make it work. Tap it once on a phone.`) : add('broken', id, title, detail)

  // 1. The phone
  if (page.viewport === null) add('broken', 'phone-size', 'The page is not set up for phones', 'It has no phone setting, so a phone shrinks the desktop page and the text gets tiny.')
  else if (/width\s*=\s*\d+/i.test(page.viewport)) add('fix', 'phone-size', 'The page has one fixed width', `It is set to “${clip(page.viewport)}”, so a phone may shrink it or cut it off.`)

  // 2. Phone numbers
  const shown = new Set(callable(page.text))
  const tel = page.links.filter(l => /^\s*tel:/i.test(l.href || ''))
  const dialled = new Set(tel.map(l => dial(l.href).to).filter(Boolean)), mixed = new Set()
  for (const l of tel) {
    const { to: dials, ok } = dial(l.href)
    const says = (l.text.match(PHONE) || []).map(digits)
    if (!dials) nowhere('call-empty', 'A call button has no number behind it', `${named(l)} has no phone number behind it.`)
    else if (!ok) {
      // Seven digits still dial in a few places, and a page with no US number may be from somewhere else.
      if (dials.length === 7) add('unsure', 'call-length', 'Tap this one yourself', `${named(l)} dials ${dials}, with no area code. Call it from a phone, or add the area code.`)
      else add(shown.size || says.length ? 'broken' : 'unsure', 'call-length', 'A call button has a wrong number of digits', `${named(l)} dials ${dials}. Check the number and put all of it on the button.`)
    } else if (says.length === 1 && says[0] !== dials) {
      mixed.add(says[0]).add(dials)
      add('broken', 'call-wrong', 'The number shown is not the number it dials', `The page shows ${pretty(says[0])}, but tapping it dials ${pretty(dials)}.`)
    }
  }
  for (const l of page.links.filter(l => /^\s*sms:/i.test(l.href || ''))) {
    const to = digits(decodeURIComponent0(l.href).replace(/^\s*sms:/i, '').split(/[?&,;]/)[0]), says = (l.text.match(PHONE) || []).map(digits)
    if (!to) nowhere('text-empty', 'A text button has no number behind it', `${named(l)} has no phone number behind it.`)
    else if (says.length === 1 && says[0] !== to) {
      mixed.add(says[0]).add(to)
      add('broken', 'text-wrong', 'The number shown is not the number it texts', `The page shows ${pretty(says[0])}, but tapping it writes to ${pretty(to)}.`)
    }
  }
  const numbers = [...new Set([...shown, ...dialled])].filter(n => !mixed.has(n)).slice(0, 30)
  // A page with many numbers lists its branches, and branches often have numbers that look alike.
  const twins = numbers.length <= 6 && numbers.flatMap((a, i) => numbers.slice(i + 1).filter(b => almost(a, b)).map(b => [a, b]))[0]
  if (twins) add('unsure', 'numbers-alike', 'Two phone numbers look almost the same', `The page has ${pretty(twins[0])} and ${pretty(twins[1])}. Call both once and fix a wrong one.`)
  for (const image of page.images) {
    const n = !thin && !image.inLink && callable(image.alt || '')[0]
    if (n && !shown.has(n) && !dialled.has(n)) add('fix', 'call-picture', 'A phone number may only be in a picture', `A picture says ${pretty(n)}, and nothing on the page dials it. Add it as text with a call link.`)
  }
  if (!thin && shown.size && !dialled.size) add('fix', 'call-plain', 'The phone number may not be tappable', `${pretty([...shown][0])} is plain text here. Some phones turn it into a link by themselves, some don’t.`)

  for (const l of page.links.filter(l => /^\s*mailto:/i.test(l.href || ''))) {
    const says = l.text.match(MAIL)?.[0], to = decodeURIComponent0(l.href).replace(/^\s*mailto:/i, '').split('?')[0].trim()
    if (says && to && !to.toLowerCase().includes(says.toLowerCase())) add('fix', 'mail-other', 'An email link writes to another address', `The page shows ${clip(says)}, but tapping it writes to ${clip(to)}. Check that both are yours.`)
  }

  // 3. Buttons and links that go nowhere
  for (const l of page.links) {
    if (/^\s*mailto:\s*$/i.test(l.href || '')) nowhere('mail-empty', 'An email link has no address behind it', `${named(l)} opens an empty message. Put your email address on it.`)
    // A link styled as a button, with no address at all.
    const unlinked = l.href === undefined && l.attrs.name === undefined && /btn|button/i.test(l.attrs.class || '') && WANTS.test(l.text)
    if ((l.href === undefined && !unlinked) || l.attrs.role === 'button' || l.attrs['aria-haspopup'] || l.attrs['aria-expanded'] !== undefined || l.attrs['data-toggle'] || l.attrs['data-bs-toggle']) continue
    const href = (l.href || '').trim(), wants = (ASK.test(l.text) && !QUESTION.test(l.text)) || (l.text.match(PHONE) || []).length > 0
    if (!wants || l.text.length > 90) continue
    const scripted = l.attrs.onclick !== undefined || Object.keys(l.attrs).some(k => /^(@click|x-on|ng-|data-(popup|modal|target|elementor|open|fancybox|remodal|action|widget))/.test(k)) || /popup|modal|lightbox|trigger|js-|open/i.test(l.attrs.class || '')
    if (/^(?:|#!?|javascript:\s*(?:void\s*\(?\s*0?\s*\)?)?[\s;]*(?:return\s+false;?)?)$/i.test(href)) {
      if (scripted) add('unsure', 'button-script', 'Tap this one yourself', `${named(l)} needs a script to open something. Tap it once on a phone.`)
      else nowhere('button-nowhere', 'A button goes nowhere', `${named(l)} has no address behind it.`)
      continue
    }
    if (/^(tel|mailto|sms|javascript|#)/i.test(href)) continue
    const goes = toUrl(href, from)
    if (!goes || !/^https?:$/.test(goes.protocol)) continue
    const toHome = sameSite(goes, homeUrl) && bare(goes) === bare(homeUrl) && !goes.hash && !goes.search
    if (toHome && !/\bhome\b/i.test(l.text) && /\b(quote|estimate|appointment|book|schedule|request|contact)\b/i.test(l.text)) {
      if (frontAsks === 'maybe') add('unsure', 'button-home', 'Tap this one yourself', `Tap ${named(l)} once on a phone. It leads to the front page, which should then show a form or a calendar.`)
      else if (frontAsks === 'no') nowhere('button-home', 'A button only leads to the home page', `${named(l)} should open a way to ask, but it goes to the front page.`)
    }
  }

  // A <button> outside a form does nothing unless a script gives it a job.
  for (const b of page.buttons) {
    const a = b.attrs
    if (b.inForm || b.inLink || b.text.length > 90 || !WANTS.test(b.text) || QUESTION.test(b.text)) continue
    if (Object.keys(a).some(k => /^(onclick|form|popovertarget|command|commandfor|aria-haspopup|aria-expanded|aria-controls|data-.*)$/.test(k)) || /popup|modal|lightbox|trigger|js-|open/i.test(a.class || '')) continue
    if (scripts) add('unsure', 'button-dead', 'Tap this one yourself', `${named(b)} is a button with no link behind it. Tap it once. If nothing happens, link it to your form.`)
    else add('broken', 'button-dead', 'A button does nothing', `${named(b)} has no link and no script behind it. Link it to your form.`)
  }

  // 4. Forms
  for (const f of real) {
    const action = (f.action ?? '').trim()
    if (/^mailto:/i.test(action)) add('fix', 'form-mail', 'A form tries to open the visitor’s email program', 'Many people have none set up on their computer, so the request never gets sent.')
    else if (/^http:/i.test(action) && url.protocol === 'https:') add('broken', 'form-unsafe', 'A form sends its answers without protection', 'The browser warns people before sending. Many will stop there.')
    else if (!action || action === '#') { if (!page.scripts) add('unsure', 'form-nowhere', 'A form doesn’t say where it sends', 'It may send to its own page, which can work. Send yourself one request and see if it arrives.') }
    // Only a form that was clearly made to be sent: it says “post”, or it has a button that can’t send.
    if (f.closed && !f.send && !page.sendFor.has(f.attrs.id) && (f.method === 'post' || f.dud) && !(scripts && f.dud)) {
      if (scripts) add('unsure', 'form-no-send', 'Tap this one yourself', 'A form has no real send button. Open it on a phone and check that you can see one.')
      else add('broken', 'form-no-send', 'A form has no send button', 'People fill it in and can’t send it. Add a send button.')
    }
    if (f.attrs.novalidate === undefined && f.fields.some(x => x.stuck)) {
      if (scripts) add('unsure', 'form-hidden', 'Tap this one yourself', 'A form has a hidden box that must be filled in. Send yourself one request and see that it goes.')
      else add('broken', 'form-hidden', 'A form asks for a box nobody can see', 'A hidden box must be filled in, so the form never sends. Show the box or make it optional.')
    }
    // Only when the form says “get” itself. With no method, a script often sends it another way.
    if (/^get$/i.test(f.attrs.method || '') && !/^mailto:/i.test(action) && f.fields.some(x => /^(email|tel|textarea)$/.test(x.type) || /e-?mail|phone|message/i.test(x.name))) add(scripts ? 'unsure' : 'fix', 'form-get', 'A form may put private details in the address bar', 'What people type can end up in their browser history. Set the form to method="post".')
  }
  if (page.forms.every(isSearch) && !tools && !thin && !page.framed && PROMISES_FORM.test(page.text)) add('broken', 'form-missing', 'The page talks about a form that isn’t there', `It says “${clip(page.text.match(PROMISES_FORM)[0])}”, and there is no form on the page.`)

  const plainMail = page.text.includes('@') && page.text.match(MAIL)
  if (plainMail && !page.forms.some(isContactForm) && !tools && !page.links.some(l => /^mailto:/i.test(l.href || ''))) add('fix', 'mail-plain', 'The email address can’t be tapped', `${plainMail[0]} is plain text, and the page has no form. People have to copy it by hand.`)

  // 5. Leftovers
  const code = page.text.match(SHORTCODE)
  if (code) add('broken', 'raw-code', 'Raw code shows where a form or block should be', `Visitors see ${clip(code[0], 60)}. The plug-in behind it is off or gone.`)
  const mails = [page.text, ...page.links.map(l => /^mailto:/i.test(l.href || '') ? decodeURIComponent0(l.href) : '')].join('\n')
  const typo = mails.includes('@') && mails.match(MAIL_TYPO)
  if (typo) add('broken', 'mail-typo', 'An email address is spelled wrong', `The page uses ${typo[0]}. Mail sent there gets lost. Fix the spelling.`)
  const sample = mails.includes('@') && mails.match(SAMPLE_EMAIL)
  if (sample) add('broken', 'sample-email', 'A sample email address was never replaced', `The page still uses ${sample[0]}. A message sent there never reaches the business.`)
  for (const [look, what] of SAMPLE_WORDS) if (look.test(page.text)) add('broken', 'sample-text', 'Sample text was never replaced', `The page still shows ${what}.`)
  const fake = [...shown, ...dialled].find(d => /^(?:\d{3}5550[01]\d\d|1234567890|0000000000)$/.test(d))
  if (fake) add('broken', 'sample-phone', 'A sample phone number was never replaced', `${pretty(fake)} is a made-up number.`)

  if (/\b123 Main (?:St\b|Street\b)/i.test(page.text)) add('unsure', 'sample-address', 'Check this address', 'The page shows 123 Main Street, which builders use as a sample. If that is not yours, put your own.')
  const template = page.text.match(TEMPLATE_CODE)
  if (template) add(scripts ? 'unsure' : 'broken', 'template-code', 'Template code shows in the text', `The page has ${clip(template[0], 60)} in it. If you see that on your phone, type the real words there.`)
  const word = page.text.match(CODE_WORD)
  if (word) add(scripts ? 'unsure' : 'broken', 'code-word', 'A computer word shows where text should be', `The page shows “${word[0]}”. If you see that on your phone, have that spot fixed.`)
  if (/^hello world!$/im.test(page.text)) add('fix', 'hello-world', 'The sample post is still up', '“Hello world!” is the post WordPress makes by itself. Delete it or write your own.')
  if (/\bjust another wordpress site\b/i.test(`${page.title}\n${page.description}\n${page.text}`)) add('fix', 'wp-tagline', 'The WordPress sample line is still there', 'It says “Just another WordPress site”. Change the Tagline under Settings, General.')
  const year = Math.max(0, ...[...page.text.matchAll(COPYRIGHT)].map(m => Number(m[1]))), now = new Date().getFullYear()
  if (year && year < now - 1) add('fix', 'old-year', 'The copyright year is old', `It says ${year}. Change it to ${now}, so people see you are still in business.`)
  for (const l of page.links) if (EMPTY_SOCIAL.test(l.href || '')) add('fix', 'social', 'A social link goes to no page of yours', `It opens ${clip(l.href)}. Put your own page there, or take the icon off.`)
  const odd = page.text.match(ODD_LETTERS)
  if (odd?.length > 1) add('fix', 'charset', 'Some letters show as odd signs', `The page shows things like “${odd[0]}”. Set the page to UTF-8, or have it done for you.`)

  // 6. Google
  if (onHome && !page.title) add('fix', 'no-title', 'The page has no title', 'Google and browser tabs have no name to show for it.')
  else if (onHome && /^(home|homepage|untitled|index|welcome|my site|new page)$/i.test(page.title)) add('fix', 'weak-title', 'The page title says nothing', `It is just “${page.title}”. The business name and city belong there.`)

  // Is there any way to ask from here? Used for buttons on other pages that lead to this one.
  const self = bare(url), reach = asks !== 'no' || shown.size > 0 || dialled.size > 0 || MAIL.test(page.text) ||
    page.forms.some(f => !isSearch(f) && f.fields.some(x => x.type === 'tel')) || page.buttons.some(b => WANTS.test(b.text)) ||
    page.links.some(l => {
      const href = (l.href || '').trim()
      if (/^(tel|sms):|^mailto:./i.test(href)) return true
      const u = toUrl(href, from)
      if (!u || !/^https?:$/.test(u.protocol) || bare(u) === self) return false
      return WANTS.test(l.text) || (!sameSite(u, url) && (FORM_TOOL.test(href) || /wa\.me|m\.me|whatsapp|messenger/i.test(href)))
    })

  return { page, results: out, asks, reach }
}

const isSearch = f => /search/i.test(`${f.attrs.role || ''} ${f.attrs.class || ''} ${f.attrs.id || ''} ${f.action || ''}`) || f.fields.some(x => x.type === 'search') || (f.fields.length === 1 && /^(s|q|search)\b/i.test(f.fields[0].name))

function isContactForm(f) {
  if (isSearch(f)) return false
  if (f.fields.some(x => x.type === 'password')) return false
  return f.fields.length >= 2 || f.fields.some(x => x.type === 'textarea')
}

function decodeURIComponent0(s) { try { return decodeURIComponent(s) } catch { return s } }

/** The pages worth opening next: where a customer would go to ask for something. */
export function pagesToOpen(page, address, most = 5) {
  const url = new URL(address), from = toUrl(page.base || '', url) || url, seen = new Map()
  for (const l of page.links) {
    const u = toUrl((l.href || '').trim(), from)
    if (!u || !/^https?:$/.test(u.protocol) || !sameSite(u, url) || u.port || /^\/cdn-cgi\//.test(u.pathname) || /\.(pdf|jpe?g|png|gif|webp|zip|docx?)$/i.test(u.pathname)) continue
    u.hash = ''
    if (bare(u) === bare(url)) continue
    const score = /quote|estimate|appointment|book|schedul|request/i.test(l.text + u.pathname) ? 3 : /contact/i.test(l.text + u.pathname) ? 4 : /service|about/i.test(l.text) ? 1 : 0
    // With and without the last slash is one page.
    const key = bare(u) + u.search, old = seen.get(key)
    if (!old || old.score < score) seen.set(key, { href: u.href, text: l.text, score })
  }
  return [...seen.values()].sort((a, b) => b.score - a.score).slice(0, most)
}

const ORDER = { broken: 0, fix: 1, unsure: 2 }

/** Same problem on several pages is one problem. */
export function merge(results) {
  const all = new Map()
  for (const r of results) {
    const key = r.id + '|' + r.detail, old = all.get(key)
    if (old) { if (!old.pages.includes(r.page)) old.pages.push(r.page) }
    else all.set(key, { level: r.level, id: r.id, title: r.title, detail: r.detail, pages: [r.page] })
  }
  return [...all.values()].sort((a, b) => ORDER[a.level] - ORDER[b.level])
}
