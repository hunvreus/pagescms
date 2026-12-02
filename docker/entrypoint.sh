#!/bin/sh
set -eu

if [ "${RUN_MIGRATIONS:-true}" != "false" ]; then
  node dist/package/runtime-entry.mjs migrate
fi

exec node dist/package/runtime-entry.mjs start
