#!/bin/sh
set -e

echo "📦 Running database migrations..."
node ./scripts/migrate.js

echo "🚀 Starting SvelteKit server..."
exec node ./build/index.js
