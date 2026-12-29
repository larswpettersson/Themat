# Themat som webbtjänst. Bygger appen och servern, och kör en enda fil utan node_modules.
FROM node:22-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:cloud && npm run build:server

FROM node:22-slim
ENV NODE_ENV=production PORT=8080 STATIC_DIR=dist-cloud
WORKDIR /app
# OpenShift kör med ett slumpat användar-id i grupp 0. Filerna behöver bara gå att läsa.
COPY --from=build --chown=1001:0 --chmod=a+rX /src/dist-server ./dist-server
COPY --from=build --chown=1001:0 --chmod=a+rX /src/dist-cloud ./dist-cloud
USER 1001:0
EXPOSE 8080
CMD ["node", "dist-server/index.mjs"]
