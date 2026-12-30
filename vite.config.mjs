import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { createBlogApi } from './server/api.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'BLOG_')
  const api = createBlogApi({
    passwordHash: env.BLOG_ADMIN_PASSWORD_HASH,
    publicOrigin: env.BLOG_PUBLIC_ORIGIN,
    directory: env.BLOG_CONTENT_DIR,
  })

  return {
    plugins: [
      react(),
      {
        name: 'blog-api',
        configureServer(server) {
          server.middlewares.use(api)
        },
      },
    ],
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/content/**', '**/server/**'] },
      watch: { ignored: ['**/content/**'] },
    },
  }
})
