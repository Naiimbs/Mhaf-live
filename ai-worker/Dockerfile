# syntax=docker/dockerfile:1
# MHAF Live AI Team worker. Build from the repository root:
#   docker build -f ai-worker/Dockerfile -t mhaf-ai-worker .
FROM node:24-slim
WORKDIR /app/ai-worker
ENV NODE_ENV=production
COPY ai-worker/package.json ai-worker/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY ai-worker/src ./src
USER node
CMD ["node", "src/agent.ts", "start"]
