# Stage 1: Vendor build for Laravel backend
FROM composer:2 AS backend-vendor
WORKDIR /app
COPY backend/composer.json backend/composer.lock ./
RUN composer install \
    --no-dev \
    --no-interaction \
    --prefer-dist \
    --optimize-autoloader \
    --no-scripts

# Stage 2: Laravel Backend production image
FROM dunglas/frankenphp:1-php8.4 AS backend

# Install PHP extensions required by Laravel & Octane
RUN install-php-extensions \
    pdo_mysql \
    redis \
    pcntl \
    intl \
    zip \
    bcmath \
    opcache

# Copy production PHP INI configuration
RUN cp $PHP_INI_DIR/php.ini-production $PHP_INI_DIR/php.ini

WORKDIR /app

# Copy application source code
COPY backend/ .

# Copy vendor dependencies from vendor stage
COPY --from=backend-vendor /app/vendor /app/vendor

# Copy entrypoint script and prepare permissions / line endings
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh && \
    chmod +x /usr/local/bin/entrypoint.sh

# Ensure storage and bootstrap/cache directories exist and are writable
RUN mkdir -p storage/app/public \
             storage/framework/cache/data \
             storage/framework/sessions \
             storage/framework/views \
             storage/logs \
             bootstrap/cache && \
    chmod -R 775 storage bootstrap/cache

# Run package discovery without environment file dependencies
RUN php artisan package:discover --ansi

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD php -r "exit(@file_get_contents('http://127.0.0.1:8000/up') === false ? 1 : 0);"

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]


# Stage 3: Frontend build stage
FROM node:22-alpine AS frontend-build
WORKDIR /app

COPY frontend/package*.json ./
RUN npm ci

ARG VITE_APP_NAME
ARG VITE_API_URL
ENV VITE_APP_NAME=${VITE_APP_NAME}
ENV VITE_API_URL=${VITE_API_URL}

COPY frontend/ ./
RUN npm run build


# Stage 4: Frontend production image with Caddy
FROM caddy:2-alpine AS frontend

COPY --from=frontend-build /app/dist /srv

# Inline Caddyfile generation
RUN printf ':80\n\nroot * /srv\nencode zstd gzip\ntry_files {path} /index.html\nfile_server\n' > /etc/caddy/Caddyfile && \
    caddy validate --config /etc/caddy/Caddyfile

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:80/ > /dev/null || exit 1
