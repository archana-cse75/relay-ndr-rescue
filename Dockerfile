FROM node:24.16.0-bookworm-slim
WORKDIR /app
COPY package.json brands.json engine.js language.js tms.js seed.js server.js ./
COPY public/ ./public/
RUN mkdir /app/data && chown node:node /app/data
ENV HOST=0.0.0.0 PORT=4317
EXPOSE 4317
USER node
CMD ["node","server.js"]
