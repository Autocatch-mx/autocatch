# syntax=docker/dockerfile:1
ARG ALPINE_VERSION=3.19
ARG NODE_VERSION=20

FROM node:${NODE_VERSION}-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY handler.mjs ./
RUN chmod +x handler.mjs

FROM alpine:${ALPINE_VERSION}
LABEL maintainer="OpenAutocatch Contributors" \
      org.opencontainers.image.description="Open-source catch-all MTA with Maildir storage" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.source="https://github.com/openautocatch/mta"

RUN apk add --no-cache \
    postfix \
    postfix-pcre \
    rspamd \
    rspamd-client \
    redis \
    nodejs \
    bash \
    busybox-extras \
    unbound \
    libgcc \
    ca-certificates \
    curl \
    openssl

RUN adduser -D -s /bin/false mailhandler && \
    mkdir -p /app/data /etc/postfix/maps /etc/unbound && \
    chown -R unbound:unbound /etc/unbound

RUN wget -q -S https://www.internic.net/domain/named.cache -O /etc/unbound/root.hints && \
    chown unbound:unbound /etc/unbound/root.hints

COPY --from=builder /app /app

COPY main.cf /etc/postfix/main.cf
COPY master.cf /etc/postfix/master.cf
COPY catchall_maps /etc/postfix/catchall_maps
COPY helo_access /etc/postfix/helo_access
COPY milter_headers.conf /etc/postfix/milter_headers.conf
COPY rspamd/actions.conf /etc/rspamd/local.d/actions.conf
COPY rspamd/settings.conf /etc/rspamd/local.d/settings.conf
COPY rspamd/milter_headers.conf /etc/rspamd/local.d/milter_headers.conf
COPY rspamd/worker-proxy.inc /etc/rspamd/local.d/worker-proxy.inc
COPY rspamd/worker-normal.inc /etc/rspamd/local.d/worker-normal.inc
COPY rspamd/dkim_signing.conf /etc/rspamd/local.d/dkim_signing.conf
COPY rspamd/arc.conf /etc/rspamd/local.d/arc.conf
COPY rspamd/ratelimit.conf /etc/rspamd/local.d/ratelimit.conf
COPY rspamd/redis.conf /etc/rspamd/local.d/redis.conf
COPY rspamd/options.inc /etc/rspamd/local.d/options.inc
COPY rspamd/rspamd.local.lua /etc/rspamd/local.d/rspamd.local.lua
COPY unbound.conf /etc/unbound/unbound.conf
COPY wrapper.sh /app/wrapper.sh
COPY worker.mjs /app/worker.mjs
COPY entrypoint.sh /entrypoint.sh

RUN chmod +x /entrypoint.sh /app/handler.mjs /app/wrapper.sh /app/worker.mjs && \
    chown -R mailhandler:mailhandler /app/data && \
    chmod 0644 /etc/postfix/helo_access /etc/postfix/catchall_maps /etc/postfix/milter_headers.conf

RUN postfix set-permissions 2>/dev/null || true

EXPOSE 25
VOLUME ["/app/data"]
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD bash -c "postfix status 2>/dev/null || exit 1"

ENTRYPOINT ["/entrypoint.sh"]