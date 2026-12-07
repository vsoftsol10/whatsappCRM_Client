FROM node:22-slim
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate
COPY . .
ENV NODE_ENV=production
RUN chown -R node:node /app
USER node
EXPOSE 4000
CMD ["node", "src/server.js"]
