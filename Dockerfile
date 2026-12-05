FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.8.1 --activate
WORKDIR /app

COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/chain/package.json ./packages/chain/
COPY packages/node/package.json ./packages/node/

RUN pnpm install --filter @capechain/chain --filter @capechain/node --config.dangerouslyAllowAllBuilds=true

COPY packages/chain ./packages/chain
COPY packages/node ./packages/node

RUN pnpm --filter @capechain/chain build && pnpm --filter @capechain/node build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/packages/chain/package.json ./packages/chain/
COPY --from=base /app/packages/chain/dist ./packages/chain/dist
COPY --from=base /app/packages/chain/node_modules ./packages/chain/node_modules
COPY --from=base /app/packages/node/package.json ./packages/node/
COPY --from=base /app/packages/node/dist ./packages/node/dist
COPY --from=base /app/packages/node/node_modules ./packages/node/node_modules

EXPOSE 4000 6001
CMD ["node", "packages/node/dist/index.js"]
