import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createBlogApi } from './api.mjs'

const root = fileURLToPath(new URL('../dist', import.meta.url))
const index = await readFile(resolve(root, 'index.html'))
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 4173)
const api = createBlogApi({
  directory: process.env.BLOG_CONTENT_DIR,
  passwordHash: process.env.BLOG_ADMIN_PASSWORD_HASH,
  publicOrigin: process.env.BLOG_PUBLIC_ORIGIN,
})
const types = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
}

createServer((request, response) => {
  api(request, response, async () => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      const file = resolve(root, `.${pathname}`)
      const extension = extname(file)
      if (!['GET', 'HEAD'].includes(request.method) || !file.startsWith(root + sep) && file !== root) {
        response.writeHead(404).end()
      } else if (!extension) {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
        response.end(request.method === 'HEAD' ? undefined : index)
      } else if (Object.hasOwn(types, extension)) {
        const data = await readFile(file)
        response.writeHead(200, { 'Content-Type': types[extension], 'X-Content-Type-Options': 'nosniff' })
        response.end(request.method === 'HEAD' ? undefined : data)
      } else {
        response.writeHead(404).end()
      }
    } catch {
      response.writeHead(404).end()
    }
  })
}).listen(port, host, () => console.log(`Wilson's Blog disponível em http://${host}:${port}`))
