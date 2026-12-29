FROM node:24-alpine AS deps
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --foreground-scripts --no-audit --no-fund

FROM deps AS build
COPY backend/ ./
ENV NODE_ENV=production
RUN npm run build

FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --foreground-scripts --no-audit --no-fund

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
RUN mkdir -p public/uploads && chown -R node:node /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node backend/package.json backend/tsconfig.json backend/favicon.png ./
COPY --chown=node:node backend/database ./database
# `strapi start` lê o tsconfig para achar o dist/ e falha (TS18003) se não
# houver nenhum .ts que ele inclua; por isso as fontes vão junto, como no
# Dockerfile oficial do Strapi.
COPY --chown=node:node backend/config ./config
COPY --chown=node:node backend/src ./src
COPY --chown=node:node backend/public/robots.txt ./public/
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 1337
CMD ["npm", "run", "start"]
