# The app as a container: Next.js standalone server on Node, no dev dependencies.
#   docker build -t cafeotheque .
# Run-time configuration (not baked in): SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY; optional:
# GEMINI_KEY, ACCESS_REQUESTS_TO and SMTP_*. Deployed to Kubernetes from deploy/ (see deploy/README.md).

FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts/copy-zxing.mjs scripts/
RUN mkdir -p public && npm ci --no-audit --no-fund

FROM node:24-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
COPY --from=deps /app/node_modules node_modules
COPY --from=deps /app/public public
COPY . .
RUN npm run build

FROM node:24-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static .next/static
COPY --from=build --chown=node:node /app/public public
USER node
EXPOSE 3000
# Which build this is, shown at /version: CI passes the image it pushes and its commit
# (.github/workflows/ci.yml). Last, so a new tag does not rebuild the layers above.
ARG APP_IMAGE=
ARG APP_COMMIT=
ENV APP_IMAGE=$APP_IMAGE APP_COMMIT=$APP_COMMIT
CMD ["node", "server.js"]
