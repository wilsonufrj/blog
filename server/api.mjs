import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const defaultDirectory = fileURLToPath(new URL('../content/', import.meta.url))
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const imageFormats = {
  'image/png': { extension: 'png', valid: (data) => data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
  'image/jpeg': { extension: 'jpg', valid: (data) => data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')) },
  'image/webp': { extension: 'webp', valid: (data) => data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' },
  'image/gif': { extension: 'gif', valid: (data) => /^GIF8[79]a$/.test(data.toString('ascii', 0, 6)) },
}
const maxImageBytes = 5 * 1024 * 1024
const hash = (value) => createHash('sha256').update(value).digest()
const adminUsername = 'admin'
const defaultAdminPasswordHash = 'd5f78fcea8c0331b1ed7aa31f48fad14:c0ba3e7093b9177cc7551956c5a432c056ebee6a21d43568ca665c1fcffedc5823f2e36d37127f4b2840f415578be97fceec16408c286081b109ab9e7d5e62e2'
const sessionLifetime = 8 * 60 * 60
const cookieName = 'margem_session'
const deriveKey = promisify(scrypt)

function derivePasswordKey(password, salt) {
  return deriveKey(password, salt, 64, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })
}

export async function hashAdminPassword(password) {
  const salt = randomBytes(16)
  const key = await derivePasswordKey(password, salt)
  return `${salt.toString('hex')}:${key.toString('hex')}`
}

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function json(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(body))
}

async function readJson(request, maxBytes) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new RequestError(415, 'Envie os dados em JSON.')
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length
    if (bytes > maxBytes) {
      request.resume()
      throw new RequestError(413, 'O conteúdo excede o tamanho permitido.')
    }
    chunks.push(chunk)
  }
  let value
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new RequestError(400, 'Os dados enviados são inválidos.')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RequestError(400, 'Os dados enviados são inválidos.')
  }
  return value
}

function field(input, name, label, maxLength, required = true) {
  const value = typeof input[name] === 'string' ? input[name].trim() : ''
  if ((required && !value) || value.length > maxLength) {
    throw new RequestError(400, `Confira o campo ${label}. O limite é de ${maxLength} caracteres.`)
  }
  return value
}

function parsePost(slug, file) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(file)
  if (!match) return undefined
  const metadata = Object.fromEntries(match[1].split(/\r?\n/).map((line) => {
    const separator = line.indexOf(':')
    return [line.slice(0, separator), JSON.parse(line.slice(separator + 1))]
  }))
  if (typeof metadata.title !== 'string' || !Number.isFinite(Date.parse(metadata.date))) return undefined
  return { ...metadata, slug, markdown: match[2].trim() }
}

async function atomicWrite(path, data) {
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, data, { flag: 'wx' })
    await rename(temporary, path)
  } finally {
    await unlink(temporary).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
  }
}

export function createBlogApi({ directory, passwordHash = defaultAdminPasswordHash, publicOrigin } = {}) {
  const content = resolve(directory || defaultDirectory)
  const posts = join(content, 'posts')
  const uploads = join(content, 'uploads')
  if (!/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(passwordHash)) {
    throw new Error('BLOG_ADMIN_PASSWORD_HASH deve conter o salt e o hash scrypt em hexadecimal.')
  }
  const [salt, expectedKey] = passwordHash.split(':').map((value) => Buffer.from(value, 'hex'))
  const origin = publicOrigin ? new URL(publicOrigin).origin : undefined
  const sessions = new Map()
  let pendingMutation = Promise.resolve()
  let failedLogins = 0
  let retryAt = 0
  let verifying = false

  function sessionToken(request) {
    const cookie = request.headers.cookie?.split(';').find((part) => part.trimStart().startsWith(`${cookieName}=`))
    return cookie?.trim().slice(cookieName.length + 1)
  }

  function hasSession(request) {
    const token = sessionToken(request)
    const expires = sessions.get(token)
    if (expires > Date.now()) return true
    sessions.delete(token)
    return false
  }

  function setSessionCookie(request, response, token, maxAge) {
    const secure = request.socket.encrypted || origin?.startsWith('https://') ? '; Secure' : ''
    response.setHeader('Set-Cookie', `${cookieName}=${token}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Strict${secure}`)
  }

  function authorize(request) {
    if (!hasSession(request)) throw new RequestError(401, 'Entre na sua conta para continuar.')
  }

  function checkOrigin(request) {
    const { origin: incoming, host, 'sec-fetch-site': fetchSite } = request.headers
    const expected = origin || `${request.socket.encrypted ? 'https' : 'http'}://${host}`
    if ((incoming && incoming !== expected) || (fetchSite && fetchSite !== 'same-origin')) {
      throw new RequestError(403, 'Origem da solicitação inválida.')
    }
  }

  async function logIn(request, response) {
    const { username, password } = await readJson(request, 4096)
    if (typeof username !== 'string' || username.length > 64 || typeof password !== 'string' || password.length > 256) {
      throw new RequestError(400, 'Confira o usuário e a senha informados.')
    }
    if (verifying || Date.now() < retryAt) {
      throw new RequestError(429, 'Aguarde um momento antes de tentar entrar novamente.')
    }
    verifying = true
    try {
      const key = await derivePasswordKey(password, salt)
      if (!timingSafeEqual(key, expectedKey) || username !== adminUsername) {
        failedLogins += 1
        if (failedLogins === 5) {
          failedLogins = 0
          retryAt = Date.now() + 60_000
        }
        throw new RequestError(401, 'Usuário ou senha incorretos.')
      }
      failedLogins = 0
      sessions.delete(sessionToken(request))
      const now = Date.now()
      for (const [token, expires] of sessions) {
        if (expires <= now) sessions.delete(token)
      }
      const token = randomBytes(32).toString('base64url')
      sessions.set(token, now + sessionLifetime * 1000)
      setSessionCookie(request, response, token, sessionLifetime)
    } finally {
      verifying = false
    }
  }

  function mutatePost(operation) {
    const result = pendingMutation.then(operation)
    pendingMutation = result.catch(() => {})
    return result
  }

  async function loadPost(slug) {
    try {
      const post = parsePost(slug, await readFile(join(posts, `${slug}.md`), 'utf8'))
      if (post) return post
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    }
    throw new RequestError(404, 'Publicação não encontrada.')
  }

  async function listPosts() {
    await mkdir(posts, { recursive: true })
    const files = await readdir(posts)
    const entries = await Promise.all(files
      .filter((file) => file.endsWith('.md') && slugPattern.test(file.slice(0, -3)))
      .map(async (file) => {
        try {
          const { markdown, ...summary } = await loadPost(file.slice(0, -3))
          return { ...summary, readMinutes: Math.max(1, Math.ceil(markdown.split(/\s+/).length / 210)) }
        } catch (error) {
          if (error.status !== 404) throw error
        }
      }))
    return entries.filter(Boolean).sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.slug.localeCompare(b.slug))
  }

  async function savePost(request, slug) {
    const input = await readJson(request, 750_000)
    const title = field(input, 'title', 'título', 130)
    const subtitle = field(input, 'subtitle', 'subtítulo', 180)
    const intro = field(input, 'intro', 'introdução', 420)
    const markdown = field(input, 'markdown', 'conteúdo', 500_000)
    const cover = field(input, 'cover', 'imagem de capa', 2000, false)
    if (cover && !/^https?:\/\/[^\s]+$|^\/(?:images|uploads)\/[\w./-]+$/i.test(cover)) {
      throw new RequestError(400, 'Use um endereço HTTP ou HTTPS para a imagem de capa.')
    }
    const category = field(input, 'category', 'categoria', 20)
    if (!['artigo', 'experimento'].includes(category)) {
      throw new RequestError(400, 'Selecione uma categoria válida.')
    }
    const base = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').slice(0, 90).replace(/^-|-$/g, '')
    const postSlug = slug || `${base || 'publicacao'}-${randomUUID().slice(0, 8)}`
    return mutatePost(async () => {
      const date = slug ? (await loadPost(slug)).date : new Date().toISOString()
      const metadata = { title, subtitle, intro, category, date, ...(cover && { cover }) }
      const header = Object.entries(metadata).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')
      await mkdir(posts, { recursive: true })
      await atomicWrite(join(posts, `${postSlug}.md`), `---\n${header}\n---\n\n${markdown}\n`)
      return { ...metadata, slug: postSlug, markdown }
    })
  }

  async function uploadImage(request) {
    const input = await readJson(request, 7 * 1024 * 1024)
    const format = typeof input.type === 'string' && Object.hasOwn(imageFormats, input.type) && imageFormats[input.type]
    const data = typeof input.data === 'string' ? Buffer.from(input.data, 'base64') : Buffer.alloc(0)
    if (!format || data.length > maxImageBytes || !format.valid(data)) {
      throw new RequestError(400, 'Escolha uma imagem PNG, JPG, WebP ou GIF com até 5 MB.')
    }
    const name = `${hash(data).toString('hex')}.${format.extension}`
    await mkdir(uploads, { recursive: true })
    await atomicWrite(join(uploads, name), data)
    return { url: `/uploads/${name}` }
  }

  return async function blogApi(request, response, next) {
    const pathname = new URL(request.url, 'http://localhost').pathname
    if (!pathname.startsWith('/api/') && !pathname.startsWith('/uploads/')) return next()
    try {
      const method = request.method
      const post = /^\/api\/(admin\/)?posts(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?$/.exec(pathname)
      const image = /^\/uploads\/([a-f0-9]{64}\.(png|jpg|webp|gif))$/.exec(pathname)
      if (image && method === 'GET') {
        const data = await readFile(join(uploads, image[1]))
        const type = Object.keys(imageFormats).find((key) => imageFormats[key].extension === image[2])
        response.writeHead(200, {
          'Content-Type': type,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        })
        return response.end(data)
      }
      if (['POST', 'PUT', 'DELETE'].includes(method)) checkOrigin(request)
      if (pathname === '/api/session') {
        if (method === 'GET') return json(response, 200, { username: hasSession(request) ? adminUsername : null })
        if (method === 'POST') {
          await logIn(request, response)
          return json(response, 200, { username: adminUsername })
        }
        if (method === 'DELETE') {
          sessions.delete(sessionToken(request))
          setSessionCookie(request, response, '', 0)
          return json(response, 200, { username: null })
        }
      }
      if (post) {
        const [, admin, slug] = post
        if (admin || method !== 'GET') authorize(request)
        if (method === 'GET') return json(response, 200, slug ? await loadPost(slug) : await listPosts())
        if (method === 'POST' && !slug) return json(response, 201, await savePost(request))
        if (method === 'PUT' && slug) return json(response, 200, await savePost(request, slug))
        if (method === 'DELETE' && slug) {
          await mutatePost(async () => {
            await loadPost(slug)
            await unlink(join(posts, `${slug}.md`))
          })
          return json(response, 200, { deleted: true })
        }
      }
      if (method === 'POST' && pathname === '/api/uploads') {
        authorize(request)
        return json(response, 201, await uploadImage(request))
      }
      throw new RequestError(404, 'Endereço não encontrado.')
    } catch (error) {
      if (error instanceof RequestError) return json(response, error.status, { error: error.message })
      if (error.code === 'ENOENT') return json(response, 404, { error: 'Arquivo não encontrado.' })
      console.error(error)
      return json(response, 500, { error: 'O servidor não conseguiu concluir a operação.' })
    }
  }
}
