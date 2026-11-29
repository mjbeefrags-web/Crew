FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY scripts ./scripts
COPY public ./public
ARG VITE_DATA_MODE=api
ARG VITE_API_BASE_URL=
ARG VITE_INITIAL_ROUTE=/
ARG VITE_FEATURE_RECENTLY_VIEWED=true
ARG VITE_FEATURE_COMMAND_PALETTE=true
ARG VITE_FEATURE_AMBIENT_SOUND=true
ARG VITE_FEATURE_WORLD_WALK=true
ENV BUILD_TARGET=docker \
    VITE_DATA_MODE=$VITE_DATA_MODE \
    VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_INITIAL_ROUTE=$VITE_INITIAL_ROUTE \
    VITE_FEATURE_RECENTLY_VIEWED=$VITE_FEATURE_RECENTLY_VIEWED \
    VITE_FEATURE_COMMAND_PALETTE=$VITE_FEATURE_COMMAND_PALETTE \
    VITE_FEATURE_AMBIENT_SOUND=$VITE_FEATURE_AMBIENT_SOUND \
    VITE_FEATURE_WORLD_WALK=$VITE_FEATURE_WORLD_WALK
RUN npm run build

FROM nginx:1.29-alpine AS runtime
COPY deploy/nginx-http.conf /etc/nginx/conf.d/00-http.conf
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
