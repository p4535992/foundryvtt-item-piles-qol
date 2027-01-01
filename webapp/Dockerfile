FROM mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
ENV NODE_ENV=production HOME=/tmp
USER pwuser

FROM deps AS app
COPY server.mjs foundry.mjs sheet.mjs qol-window.mjs market.mjs rewards.mjs external-scene.mjs encounter-builder.mjs container.mjs library.mjs ./
COPY public/ public/
EXPOSE 8787
CMD ["node", "container.mjs"]
