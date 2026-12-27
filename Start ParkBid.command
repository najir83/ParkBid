#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$PWD/.node/bin:$PATH"
cd server
unset MONGODB_URI REDIS_URL
exec node src/server.js
