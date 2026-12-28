FROM node:22-slim AS build
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
WORKDIR /app
COPY package*.json ./
RUN npm install --include=dev --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY functions/package*.json ./functions/
RUN npm --prefix functions ci --omit=dev --no-audit --no-fund
COPY functions/*.cjs ./functions/
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "functions/web.cjs"]
