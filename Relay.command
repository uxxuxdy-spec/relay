#!/bin/sh
cd "$(dirname "$0")" || exit 1
nohup ./runtime/node --no-warnings app/server.cjs </dev/null >/dev/null 2>&1 &
