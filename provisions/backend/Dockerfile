# The API (RXF-012). Build context is `provisions/` (the npm workspace root), not this folder:
#   cd provisions && docker build -f backend/Dockerfile -t rxf-api .

FROM node:22-alpine AS build
WORKDIR /app
# Every workspace's package.json, so `npm ci` can check the lockfile; only the API's workspaces get installed.
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci -w @rxf/contracts -w @rxf/backend
COPY packages/contracts packages/contracts
COPY backend backend
RUN npm run build -w @rxf/backend

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev -w @rxf/contracts -w @rxf/backend && npm cache clean --force
COPY --from=build /app/packages/contracts/dist packages/contracts/dist
COPY --from=build /app/backend/dist backend/dist
# Read at run time by `backend/dist/db/migrate.js` (the release command).
COPY backend/drizzle backend/drizzle
USER node
EXPOSE 3000
CMD ["node", "backend/dist/main.js"]
