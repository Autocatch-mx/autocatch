#!/bin/bash
set -e

chown -R mailhandler:mailhandler /app/data
chown -R rspamd:rspamd /etc/rspamd/local.d 2>/dev/null || true

mkdir -p /app/data/mail /app/data/dkim
chown -R mailhandler:mailhandler /app/data/mail
chown -R rspamd:rspamd /app/data/dkim
chmod 750 /app/data/dkim

mkdir -p /etc/unbound
if [ ! -f /etc/unbound/get_root_key.key ] || [ ! -s /etc/unbound/get_root_key.key ]; then
    echo "Generating DNSSEC trust anchor..."
    unbound-anchor -a /etc/unbound/get_root_key.key || echo "Warning: Anchor creation failed, continuing without"
fi
chown -R unbound:unbound /etc/unbound

echo "nameserver 127.0.0.1" > /etc/resolv.conf
echo "options edns0" >> /etc/resolv.conf

cat > /app/env.sh <<EOF
export OA_STORAGE_DIR="${OA_STORAGE_DIR:-/app/data/mail}"
export OA_MAX_EMAIL_SIZE="${OA_MAX_EMAIL_SIZE:-104857600}"
export OA_ATTACHMENT_SIZE_LIMIT="${OA_ATTACHMENT_SIZE_LIMIT:-0}"
export OA_WEBHOOK_URL="${OA_WEBHOOK_URL:-}"
export OA_WEBHOOK_SECRET="${OA_WEBHOOK_SECRET:-}"
export OA_HOSTNAME="${OA_HOSTNAME:-mx1.example.com}"
EOF
chmod 644 /app/env.sh

graceful_shutdown() {
    echo "Shutting down services gracefully..."
    postfix stop 2>/dev/null || true
    kill -TERM "$WORKER_PID" 2>/dev/null || true
    kill -TERM "$RSPAMD_PID" 2>/dev/null || true
    redis-cli shutdown 2>/dev/null || true
    kill -TERM "$UNBOUND_PID" 2>/dev/null || true
    wait
    exit 0
}
trap graceful_shutdown SIGINT SIGTERM

echo "Starting Unbound DNS resolver..."
unbound -d -c /etc/unbound/unbound.conf &
UNBOUND_PID=$!
for i in $(seq 1 30); do
    if nc -z 127.0.0.1 53 2>/dev/null; then
        echo "Unbound is ready"
        break
    fi
    sleep 0.5
done

echo "Starting Redis..."
redis-server --daemonize yes
for i in $(seq 1 30); do
    if redis-cli ping 2>/dev/null | grep -q PONG; then
        echo "Redis is ready"
        break
    fi
    sleep 0.5
done

echo "Starting Rspamd..."
rspamd -u rspamd -g rspamd &
RSPAMD_PID=$!
for i in $(seq 1 60); do
    if nc -z 127.0.0.1 11332 2>/dev/null; then
        echo "Rspamd milter is ready"
        break
    fi
    sleep 0.5
done

postconf -e "maillog_file = /dev/stdout"

echo "Starting webhook worker..."
source /app/env.sh
node /app/worker.mjs &
WORKER_PID=$!

echo "Starting Postfix..."
postfix start

echo "Container is fully active. Monitoring child processes..."
while true; do
    if ! kill -0 "$WORKER_PID" 2>/dev/null && [ -n "$OA_WEBHOOK_URL" ]; then
        echo "Worker exited, restarting..."
        node /app/worker.mjs &
        WORKER_PID=$!
    fi
    if ! postfix status >/dev/null 2>&1; then
        echo "Postfix is not running, exiting..."
        exit 1
    fi
    sleep 5
done