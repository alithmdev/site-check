#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { checkSite } from '../src/check.mjs'

const HELP = `site-check: what is broken on a small business website, in plain words

  site-check example.com [another.com ...]

  --pages <n>   how many pages to open after the front page, 0 to 10, 5 if you leave it out
  --json        answer as JSON
  -h, --help

It reads pages. It never fills in or sends a form.
Exit codes: 0 nothing broken found, 1 something is broken, 2 it could not run.`

try {
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { pages: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } })
  if (v.help || !positionals.length) { console.log(HELP); process.exit(v.help ? 0 : 2) }
  const pages = v.pages === undefined ? 5 : Number(v.pages)
  if (!Number.isInteger(pages) || pages < 0 || pages > 10) throw new Error('--pages has to be 0 to 10')
  const all = []
  for (const address of positionals) {
    const r = await checkSite(address, { pages })
    all.push(r)
    if (v.json) continue
    console.log(`\n${r.address}\n${r.opened.length} ${r.opened.length === 1 ? 'page' : 'pages'} opened`)
    const say = { broken: 'BROKEN ', fix: 'fix    ', unsure: 'look   ' }
    for (const f of r.results) console.log(`  ${say[f.level]} ${f.title}\n          ${f.detail}\n          ${f.pages.join('\n          ')}`)
    if (!r.results.length) console.log('  Nothing broken found on the pages it opened. Still open it on your own phone once and tap every button.')
    if (r.notOpened.length && r.opened.length) console.log(`  Could not look at: ${r.notOpened.map(p => `${p.page} (${p.why})`).join(', ')}`)
  }
  if (v.json) console.log(JSON.stringify(all.length === 1 ? all[0] : all, null, 2))
  process.exitCode = all.some(r => r.results.some(f => f.level === 'broken')) ? 1 : 0
} catch (e) { console.error(e.message); process.exitCode = 2 }
