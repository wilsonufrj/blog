FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build && mkdir -p content/posts

FROM node:24-bookworm-slim
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4173

COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/content/posts ./content/posts
RUN mkdir -p content/uploads && chown -R node:node content

USER node
EXPOSE 4173
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/posts').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["sh", "-c", ": \"${BLOG_ADMIN_PASSWORD_HASH:?Configure BLOG_ADMIN_PASSWORD_HASH}\" && exec node server/start.mjs"]
