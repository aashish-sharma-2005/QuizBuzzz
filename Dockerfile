# ---- build the React app ----
FROM node:20-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

# ---- API + sockets, also serving the built React app ----
FROM node:20-alpine
RUN apk add --no-cache python3 make g++   # only needed if bcrypt has to compile
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev && apk del python3 make g++
COPY backend ./
COPY --from=web /web/dist /app/frontend/dist
ENV NODE_ENV=production SERVE_CLIENT=true PORT=5000 UV_THREADPOOL_SIZE=16
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:5000/api/health || exit 1
USER node
CMD ["node", "src/server.js"]
