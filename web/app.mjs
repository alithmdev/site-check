const $ = id => document.getElementById(id)
const el = (tag, words, cls) => { const e = document.createElement(tag); if (words) e.textContent = words; if (cls) e.className = cls; return e }
const LEVEL = { broken: ['Broken', 'red'], fix: ['Worth fixing', 'yellow'], unsure: ['Look at this yourself', ''] }

function show(r) {
  const out = $('out'), n = l => r.results.filter(f => f.level === l).length
  out.replaceChildren()
  const broken = n('broken'), fix = n('fix'), look = n('unsure'), more = [fix && `${fix} worth fixing`, look && `${look} to look at yourself`].filter(Boolean).join(', ')
  out.append(el('p', r.state !== 'checked' ? 'It could not be checked properly' : (broken ? `${broken} ${broken === 1 ? 'thing is' : 'things are'} broken` : `Nothing broken found on the ${r.opened.length === 1 ? 'page' : `${r.opened.length} pages`} it opened`) + (more && `, ${more}`), 'sum'))
  for (const f of r.results) {
    const box = el('div', '', 'hit'), [word, colour] = LEVEL[f.level]
    box.append(el('span', word, `mark ${colour}`), el('h3', f.title), el('p', f.detail))
    const where = el('p', 'On: ', 'where')
    f.pages.slice(0, 3).forEach((p, i) => { if (!/^https?:/.test(p)) return; const a = el('a', new URL(p).pathname === '/' ? 'the front page' : new URL(p).pathname); a.href = p; a.rel = 'noopener nofollow'; a.target = '_blank'; if (i) where.append(', '); where.append(a) })
    box.append(where); out.append(box)
  }
  if (r.state === 'checked') out.append(el('p', `Opened ${r.opened.length} ${r.opened.length === 1 ? 'page' : 'pages'}.${r.notOpened.length ? ` Could not open ${r.notOpened.length} more.` : ''} Now open the site on your own phone and tap every button once.`, 'quiet'))
}

$('ask').addEventListener('submit', async e => {
  e.preventDefault()
  const address = $('address').value.trim(), out = $('out')
  if (!address) { out.replaceChildren(el('p', 'Type a web address first, like example.com', 'error sum')); $('address').focus(); return }
  $('go').disabled = true
  out.replaceChildren(el('p', 'Opening the pages…', 'sum'))
  try {
    const r = await fetch(`/api/site-check?address=${encodeURIComponent(address)}`, { headers: { accept: 'application/json' } })
    const body = await r.json()
    if (!r.ok) throw new Error(body.error)
    show(body)
  } catch (err) {
    out.replaceChildren(el('p', err instanceof SyntaxError || err instanceof TypeError || !err.message ? 'No answer came back. Check your internet and try again.' : err.message, 'error sum'))
  } finally { $('go').disabled = false }
})
