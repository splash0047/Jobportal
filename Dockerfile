FROM node:22-bookworm-slim AS web
WORKDIR /web
COPY frontend/job-portal/package*.json ./
RUN npm ci
COPY frontend/job-portal/ ./
RUN VITE_API_URL=/api VITE_PUBLIC_BOARD=false npm run build

FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends clamav ca-certificates \
    && rm -rf /var/lib/apt/lists/* && mkdir uploads && chown node:node uploads
COPY backend/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY backend/ ./
COPY --from=web /web/dist ./public
ENV NODE_ENV=production SERVE_WEB=true RESUME_UPLOADS=off CLAMSCAN_COMMAND=/usr/bin/clamscan
USER node
EXPOSE 5000
CMD ["node", "server.js"]
