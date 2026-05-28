#!/bin/bash
set -e
if [ -f /app/env.sh ]; then
    source /app/env.sh
fi
exec /usr/bin/node /app/handler.mjs "$@"