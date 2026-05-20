FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY server.js index.html ./

ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0
ENV DATA_DIR=/data

EXPOSE 8080

CMD ["node", "server.js"]
