const backendUrl = process.env.BLOG_BACKEND_URL?.trim()
const backend = backendUrl ? new URL(backendUrl) : undefined

if (backend && (backend.protocol !== 'https:' || backend.username || backend.password || backend.pathname !== '/' || backend.search || backend.hash)) {
  throw new Error('BLOG_BACKEND_URL deve conter a origem HTTPS do servidor Node.')
}

export const config = {
  trailingSlash: false,
  rewrites: [
    ...(backend ? [
      { source: '/api/:path*', destination: `${backend.origin}/api/:path*` },
      { source: '/uploads/:path*', destination: `${backend.origin}/uploads/:path*` },
    ] : []),
    { source: '/(login|sobre|admin|editor)', destination: '/index.html' },
    { source: '/publicacoes/([a-z0-9-]+)', destination: '/index.html' },
  ],
}
