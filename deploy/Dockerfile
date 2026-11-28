# Два образа из одного файла: приложение (API) и веб-сервер с собранными рабочими экранами.
# Собирает их docker compose (deploy/docker-compose.yml), вручную запускать не нужно.

# 1. Собираем рабочие экраны (web/)
FROM node:22-alpine AS web
WORKDIR /src
COPY app/css ./app/css
COPY web/package.json web/package-lock.json ./web/
RUN cd web && npm ci
COPY web ./web
RUN cd web && npm run build

# 2. Веб-сервер: раздаёт экраны и пересылает /api приложению
FROM caddy:2-alpine AS webserver
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web /src/web/dist /srv/web

# 3. Приложение. TypeScript запускается самим Node, отдельной сборки нет.
FROM node:22-alpine AS app
WORKDIR /app
ENV NODE_ENV=production
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/src ./src
COPY server/db ./db
RUN addgroup -S apex && adduser -S apex -G apex && mkdir -p /data/files && chown -R apex:apex /data
USER apex
ENV HOST=0.0.0.0 PORT=8787 FILES_DIR=/data/files
EXPOSE 8787
CMD ["node", "src/main.ts"]
