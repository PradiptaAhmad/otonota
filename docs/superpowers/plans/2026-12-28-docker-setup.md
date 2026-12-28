# Docker Setup (FrankenPHP Octane + React + MySQL + Redis) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build production-ready multi-target `Dockerfile` (`backend` FrankenPHP+Octane, `frontend` React+Caddy file server), `docker-compose.yml` (with MySQL 8.4, Redis 7, external Caddy network, `127.0.0.1` port bindings), `.dockerignore`, and centralized `.env.example`.

**Architecture:** Single root `Dockerfile` with `--target backend` and `--target frontend` keeps CI/CD builds unified while `.dockerignore` keeps the build context lean. External Caddy handles TLS/routing over an external Docker network, while `backend` and `frontend` also bind `127.0.0.1:<port>` for local access.

**Tech Stack:** Docker, Docker Compose v2+, Laravel 13, `laravel/octane`, FrankenPHP (`dunglas/frankenphp:1-php8.4`), Node 22, Vite 8, React 19, `caddy:2-alpine`, MySQL 8.4, Redis 7.

**Spec:** `docs/superpowers/specs/2026-12-28-docker-setup-design.md`

## Global Constraints
- Backend base image: `dunglas/frankenphp:1-php8.4` with PHP extensions `pdo_mysql`, `redis`, `pcntl`, `intl`, `zip`, `bcmath`, `opcache`.
- Frontend base image: `node:22-alpine` build stage, `caddy:2-alpine` runtime stage serving `/srv` on `:80` with inline `Caddyfile` (`try_files {path} /index.html`).
- Ports bound strictly to `127.0.0.1:${BACKEND_PORT:-8000}:8000` and `127.0.0.1:${FRONTEND_PORT:-3000}:80`; MySQL and Redis have no host port bindings.
- All Docker & app variables centralized in root `.env.example`.
- `backend/bootstrap/app.php` must trust proxy headers from external Caddy (`$middleware->trustProxies(at: '*')`).

## Review Focus
- Missing `APP_KEY` on first container boot: `entrypoint.sh` must fail fast with a clear error message instead of crashing cryptically during `config:cache`.
- Non-root/writable permissions on `backend/storage` and `backend/bootstrap/cache` when a named Docker volume is mounted over `storage`: `entrypoint.sh` ensures required subdirectories (`framework/sessions`, `framework/views`, `framework/cache/data`, `logs`) exist on startup.
- MySQL/Redis readiness race condition on cold start: `backend` `depends_on` uses `condition: service_healthy` for both `mysql` and `redis`.
- SPA client-side routes (e.g., `/dashboard`) returning 404 on hard refresh: frontend `Caddyfile` `try_files {path} /index.html` must serve `index.html` with 200.
- CRLF line endings on Windows host breaking `docker/entrypoint.sh` in Linux container: `entrypoint.sh` must use LF (`\n`) and `Dockerfile` strips `\r` defensively (`sed -i 's/\r$//'`).

---

### Task 1: Backend Octane & Trusted Proxy Configuration

**Files:**
- Modify: `backend/composer.json`
- Modify: `backend/composer.lock`
- Create: `backend/config/octane.php`
- Modify: `backend/bootstrap/app.php`
- Test: `backend/tests/Feature/HealthAndProxyTest.php`

**Interfaces:**
- Consumes: `laravel/framework` `^13.17`
- Produces: `laravel/octane` installed (`php artisan octane:frankenphp` available), `/up` healthcheck route respecting `X-Forwarded-Proto: https`

- [ ] **Step 1: Install `laravel/octane` and publish its config**

Run in `backend/`:
```bash
composer require laravel/octane
php artisan octane:install --server=frankenphp --no-interaction
```
Expected: `composer.json` includes `"laravel/octane"`, `config/octane.php` created.

- [ ] **Step 2: Write the failing proxy test in `backend/tests/Feature/HealthAndProxyTest.php`**

```php
<?php

namespace Tests\Feature;

use Tests\TestCase;

class HealthAndProxyTest extends TestCase
{
    public function test_health_endpoint_returns_ok(): void
    {
        $this->get('/up')->assertOk();
    }

    public function test_trusted_proxy_headers_mark_request_as_https(): void
    {
        $response = $this->withHeaders([
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'otonota.example.com',
            'X-Forwarded-Port' => '443',
        ])->get('/up');

        $response->assertOk();
        $this->assertTrue(request()->isSecure());
    }
}
```

- [ ] **Step 3: Run test to verify proxy test fails before middleware update**

Run in `backend/`:
```bash
php artisan test tests/Feature/HealthAndProxyTest.php
```
Expected: `test_trusted_proxy_headers_mark_request_as_https` FAILS (`Failed asserting that false is true`).

- [ ] **Step 4: Configure trusted proxies in `backend/bootstrap/app.php`**

Inside `->withMiddleware(function (Middleware $middleware): void { ... })`, add:
```php
$middleware->trustProxies(at: '*');
```

- [ ] **Step 5: Run test to verify it passes**

Run in `backend/`:
```bash
php artisan test tests/Feature/HealthAndProxyTest.php
```
Expected: 2 passed.

- [ ] **Step 6: Commit**

```bash
git add backend/composer.json backend/composer.lock backend/config/octane.php backend/bootstrap/app.php backend/tests/Feature/HealthAndProxyTest.php
git commit -m "feat(backend): install laravel octane and trust reverse proxy headers"
```

---

### Task 2: Root `.env.example`, `.dockerignore`, and `docker/entrypoint.sh`

**Files:**
- Modify: `.env.example`
- Create: `.dockerignore`
- Modify: `docker/entrypoint.sh`

**Interfaces:**
- Produces:
  - `.env.example`: `COMPOSE_PROJECT_NAME`, `CADDY_NETWORK`, `BACKEND_PORT`, `FRONTEND_PORT`, `OCTANE_SERVER=frankenphp`, `OCTANE_WORKERS`, `OCTANE_MAX_REQUESTS`, `RUN_MIGRATIONS`, `APP_NAME`, `APP_ENV`, `APP_KEY`, `APP_DEBUG`, `APP_URL`, `DB_CONNECTION=mysql`, `DB_HOST=mysql`, `DB_PORT=3306`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_ROOT_PASSWORD`, `SESSION_DRIVER=redis`, `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis`, `REDIS_CLIENT=phpredis`, `REDIS_HOST=redis`, `REDIS_PASSWORD`, `REDIS_PORT=6379`, `VITE_APP_NAME`, `VITE_API_URL`.
  - `docker/entrypoint.sh`: prepares `storage/framework/{sessions,views,cache/data}` & `storage/logs`, validates `APP_KEY`, optionally runs `php artisan migrate --force` when `RUN_MIGRATIONS=true`, caches config/routes/views, and `exec`s `php artisan octane:frankenphp --host=0.0.0.0 --port=8000 --workers=${OCTANE_WORKERS:-auto} --max-requests=${OCTANE_MAX_REQUESTS:-500}`.

- [ ] **Step 1: Write `.dockerignore` at repo root**

Exclude `.git`, `.env`, `.env.*`, `!.env.example`, `mobile/`, `docs/`, `node_modules/`, `frontend/node_modules/`, `frontend/dist/`, `backend/vendor/`, `backend/node_modules/`, `backend/storage/logs/*`, `backend/storage/framework/cache/*`, `backend/storage/framework/sessions/*`, `backend/storage/framework/views/*`, `backend/.phpunit.cache`, `.DS_Store`, `Thumbs.db`.

- [ ] **Step 2: Write centralized root `.env.example`**

Include all Docker Compose, Octane, Laravel, MySQL 8.4, Redis 7, and Vite build variables with safe local/prod placeholders (`APP_ENV=production`, `APP_DEBUG=false`, `BACKEND_PORT=8000`, `FRONTEND_PORT=3000`, `CADDY_NETWORK=caddy`, `DB_HOST=mysql`, `REDIS_HOST=redis`, `CACHE_STORE=redis`, `SESSION_DRIVER=redis`, `QUEUE_CONNECTION=redis`).

- [ ] **Step 3: Write `docker/entrypoint.sh` (LF line endings)**

Implement startup checks:
- `set -e`
- Ensure `storage/app/public`, `storage/framework/cache/data`, `storage/framework/sessions`, `storage/framework/views`, `storage/logs`, and `bootstrap/cache` exist.
- Check `[ -n "${APP_KEY:-}" ]` (exit 1 with clear message if empty).
- Run `php artisan migrate --force` only if `[ "${RUN_MIGRATIONS:-false}" = "true" ]`.
- Run `php artisan optimize` (caches config, routes, views, events).
- `exec php artisan octane:frankenphp --host=0.0.0.0 --port=8000 --workers="${OCTANE_WORKERS:-auto}" --max-requests="${OCTANE_MAX_REQUESTS:-500}"`.

- [ ] **Step 4: Verify shell script syntax**

Run:
```bash
sh -n docker/entrypoint.sh
```
Expected: exit code 0 (or run via `docker run --rm -v "${PWD}/docker/entrypoint.sh:/tmp/e.sh:ro" alpine sh -n /tmp/e.sh`).

- [ ] **Step 5: Commit**

```bash
git add .dockerignore .env.example docker/entrypoint.sh
git commit -m "chore(docker): add centralized env example, dockerignore, and octane entrypoint"
```

---

### Task 3: Multi-Target Root `Dockerfile`

**Files:**
- Modify: `Dockerfile`

**Interfaces:**
- Consumes: `backend/composer.json`, `backend/composer.lock`, `docker/entrypoint.sh`, `frontend/package.json`, `frontend/package-lock.json`
- Produces:
  - Build target `backend` (listening `:8000`, runs `/usr/local/bin/entrypoint.sh`)
  - Build target `frontend` (listening `:80`, serves `/srv` with SPA fallback)

- [ ] **Step 1: Write multi-stage, multi-target `Dockerfile`**

Stages:
1. `backend-vendor` (`FROM composer:2 AS backend-vendor`): copy `backend/composer.json` & `backend/composer.lock`, run `composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts`.
2. `backend` (`FROM dunglas/frankenphp:1-php8.4 AS backend`):
   - Install PHP extensions via `install-php-extensions`: `pdo_mysql`, `redis`, `pcntl`, `intl`, `zip`, `bcmath`, `opcache`.
   - Copy `php.ini-production` to `$PHP_INI_DIR/php.ini`.
   - `WORKDIR /app`, copy `backend/` and `vendor/` from `backend-vendor`.
   - Copy `docker/entrypoint.sh` -> `/usr/local/bin/entrypoint.sh`, strip `\r`, `chmod +x`.
   - `RUN php artisan package:discover --ansi` (skip if no `.env` issues; verify `artisan` runs cleanly without `.env`).
   - `EXPOSE 8000`, `HEALTHCHECK` hitting `http://127.0.0.1:8000/up`, `ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]`.
3. `frontend-build` (`FROM node:22-alpine AS frontend-build`):
   - `WORKDIR /app`, copy `frontend/package*.json`, `RUN npm ci`.
   - Accept `ARG VITE_APP_NAME` & `ARG VITE_API_URL`, export as `ENV`, copy `frontend/`, `RUN npm run build`.
4. `frontend` (`FROM caddy:2-alpine AS frontend`):
   - Copy `frontend-build` `/app/dist` -> `/srv`.
   - Inline `printf` `/etc/caddy/Caddyfile` with `:80`, `root * /srv`, `encode zstd gzip`, `try_files {path} /index.html`, `file_server`.
   - `EXPOSE 80`, `HEALTHCHECK` via `wget -qO- http://127.0.0.1:80/ > /dev/null || exit 1`.

- [ ] **Step 2: Build both targets locally to verify**

Run:
```bash
docker build --target backend -t otonota-backend:test .
docker build --target frontend -t otonota-frontend:test .
```
Expected: both builds succeed with exit code 0.

- [ ] **Step 3: Commit**

```bash
git add Dockerfile
git commit -m "build(docker): add multi-target Dockerfile for backend and frontend"
```

---

### Task 4: `docker-compose.yml` & End-to-End Stack Verification

**Files:**
- Modify: `docker-compose.yml`

**Interfaces:**
- Consumes: `Dockerfile` targets `backend` & `frontend`, `.env` (from `.env.example`)
- Produces: runnable compose stack (`backend`, `frontend`, `mysql`, `redis`) wired to `internal` + external `${CADDY_NETWORK:-caddy}`

- [ ] **Step 1: Write `docker-compose.yml`**

Services:
- `mysql`: `image: mysql:8.4`, env from `.env` (`MYSQL_DATABASE=${DB_DATABASE}`, `MYSQL_USER=${DB_USERNAME}`, `MYSQL_PASSWORD=${DB_PASSWORD}`, `MYSQL_ROOT_PASSWORD=${DB_ROOT_PASSWORD}`), volume `mysql_data:/var/lib/mysql`, healthcheck `mysqladmin ping -h 127.0.0.1 -uroot -p$$MYSQL_ROOT_PASSWORD`, network `internal`, `restart: unless-stopped`.
- `redis`: `image: redis:7-alpine`, command using `REDIS_PASSWORD` if set or standard `--appendonly yes` (with `--requirepass` if non-empty), volume `redis_data:/data`, healthcheck `redis-cli ping`, network `internal`, `restart: unless-stopped`.
- `backend`: `build: { context: ., target: backend }`, `env_file: .env`, `ports: ["127.0.0.1:${BACKEND_PORT:-8000}:8000"]`, `volumes: ["backend_storage:/app/storage"]`, `depends_on` `mysql` & `redis` (`condition: service_healthy`), networks `internal` + `caddy`, `restart: unless-stopped`.
- `frontend`: `build: { context: ., target: frontend, args: { VITE_APP_NAME: ${VITE_APP_NAME:-Otonota}, VITE_API_URL: ${VITE_API_URL:-} } }`, `ports: ["127.0.0.1:${FRONTEND_PORT:-3000}:80"]`, `depends_on: [backend]`, networks `internal` + `caddy`, `restart: unless-stopped`.
- `networks`: `internal: { driver: bridge }`, `caddy: { external: true, name: ${CADDY_NETWORK:-caddy} }`.
- `volumes`: `mysql_data`, `redis_data`, `backend_storage`.

- [ ] **Step 2: Validate compose config & boot stack (with temporary external network check)**

Run:
```bash
docker compose config --quiet
```
Create test `.env` from `.env.example` (with generated `APP_KEY` and dummy DB passwords), ensure external network exists (`docker network inspect caddy || docker network create caddy`), and test:
```bash
docker compose up -d --build
docker compose ps
```
Check endpoints:
- `curl -sSf http://127.0.0.1:8000/up` -> 200 OK
- `curl -sSf http://127.0.0.1:3000/` -> 200 OK HTML
- `curl -sSf http://127.0.0.1:3000/some/spa/route` -> 200 OK HTML (SPA fallback works)
- `docker compose exec backend php artisan about --only=environment` -> Octane/MySQL/Redis active
Then `docker compose down -v` after verification (keep `.env` clean/untracked).

- [ ] **Step 3: Commit**

```bash
git add docker-compose.yml
git commit -m "chore(docker): add docker-compose for backend, frontend, mysql, and redis"
```

---

## Self-Review
1. **Spec coverage:** Root multi-target `Dockerfile` (Task 3), `docker-compose.yml` with MySQL 8.4 + Redis 7 + external Caddy network + `127.0.0.1` bindings (Task 4), centralized `.env.example` + `.dockerignore` + `entrypoint.sh` (Task 2), `laravel/octane` + trusted proxies (Task 1). All covered.
2. **Step scan:** Every step specifies exact files, commands, and assertions. No placeholders.
3. **Type/name consistency:** Port `8000` (backend), port `80` -> `3000` (frontend), `CADDY_NETWORK`, `DB_HOST=mysql`, `REDIS_HOST=redis`, `RUN_MIGRATIONS` consistent across `.env.example`, `entrypoint.sh`, `Dockerfile`, and `docker-compose.yml`.
4. **Review Focus:** All 5 failure modes (`APP_KEY` check, storage dirs, `service_healthy`, SPA `/some/spa/route` fallback test, LF line-ending handling) pinned to Tasks 2–4.
