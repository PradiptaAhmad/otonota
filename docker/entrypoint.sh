#!/usr/bin/env sh
set -e

# Ensure Laravel storage and cache directories exist
mkdir -p storage/app/public \
         storage/framework/cache/data \
         storage/framework/sessions \
         storage/framework/views \
         storage/logs \
         bootstrap/cache

# Validate APP_KEY
if [ -z "${APP_KEY:-}" ]; then
    echo "Error: APP_KEY is not set. Please set APP_KEY in your environment." >&2
    exit 1
fi

# Optionally run database migrations
if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
    echo "Running database migrations..."
    php artisan migrate --force
fi

# Optimize Laravel (caches config, routes, views, events)
echo "Optimizing application..."
php artisan optimize

# Exec FrankenPHP via Octane
echo "Starting Octane FrankenPHP server..."
exec php artisan octane:frankenphp \
    --host=127.0.0.1 \
    --port=8000 \
    --workers="${OCTANE_WORKERS:-auto}" \
    --max-requests="${OCTANE_MAX_REQUESTS:-500}"
