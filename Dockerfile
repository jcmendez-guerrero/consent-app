# Imagen de la app para Azure Container Apps (spec 009, research R-16).
# Se construye en Azure con `az acr build`; ver DEPLOYMENT.md, sección 5.

FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
# Sin scripts: el postinstall construye la web y aquí no hay Vite.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server ./server
# server/lib/interruption.js importa src/lib/utils.js.
COPY src/lib ./src/lib
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "server/index.js"]
