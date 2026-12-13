FROM node:22-alpine AS base

WORKDIR /app

# Copy workspace manifests
COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm install --workspace=@pariseva/shared --workspace=@pariseva/api --include-workspace-root=false

# Copy source files
COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build --workspace=@pariseva/shared
RUN npm run prisma:generate --workspace=@pariseva/api
RUN npm run build --workspace=@pariseva/api
RUN mkdir -p /app/apps/api/uploads

WORKDIR /app/apps/api

EXPOSE 4000

CMD ["node", "dist/index.js"]
