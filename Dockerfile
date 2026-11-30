# The player and the decks. The tools stay out: the server needs no package.
FROM node:24-alpine
WORKDIR /app
COPY server.mjs ./
COPY site ./site
COPY decks ./decks
ENV PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
