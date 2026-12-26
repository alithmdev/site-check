// Runs the web page on your own computer: npm start, then open http://localhost:8080
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { siteCheckApi } from './src/api.mjs'

const port = Number(process.env.PORT || 8080), page = readFileSync(new URL('./index.html', import.meta.url))
http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`)
  if (url.pathname === '/api/site-check') {
    const r = await siteCheckApi(new Request(url, { method: req.method, headers: req.headers }))
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text())
  } else if (url.pathname === '/') res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page)
  else res.writeHead(404).end('Not found')
}).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`))
