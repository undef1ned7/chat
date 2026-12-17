FROM node:24.21.0-bookworm-slim AS build
WORKDIR /workspace
RUN npm install --global pnpm@10.32.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY apps/web ./apps/web
COPY apps/api/package.json ./apps/api/package.json
RUN pnpm install --frozen-lockfile --filter @relay/web...
RUN pnpm exec tsc --version
RUN pnpm --filter @relay/contracts build && pnpm --filter @relay/web build

FROM nginxinc/nginx-unprivileged:1.28.0-alpine
COPY infrastructure/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s CMD wget -q -O /dev/null http://127.0.0.1:8080/
