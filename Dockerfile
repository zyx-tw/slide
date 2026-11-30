# The service: the player, and the MCP tools with a headless Chromium to check and render decks.
# Decks are not in the image: they live in SLIDE_DECKS, a volume. decks/demo ships as an example.
FROM node:24-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY package.json package-lock.json ./
RUN npm ci --omit=dev \
 && npx playwright install --with-deps --only-shell chromium \
 && apt-get install -y --no-install-recommends fonts-noto-cjk \
 && rm -rf /var/lib/apt/lists/* /root/.npm
COPY server.mjs app.mjs ./
COPY site ./site
COPY tools ./tools
COPY decks/demo ./decks/demo
ENV PORT=8080 SLIDE_DECKS=/data/decks
EXPOSE 8080
USER node
CMD ["node", "app.mjs"]
