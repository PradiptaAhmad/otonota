# Design: Docker Setup (Backend FrankenPHP Octane + Frontend React)

**Date:** 2026-12-28
**Status:** Approved

## Intent & Why
Containerize `backend/` (Laravel 13 with FrankenPHP + Laravel Octane) and `frontend/` (React 19 + Vite 8) for production deployment and CI/CD behind an external Caddy reverse proxy, while supporting MySQL 8.4 and Redis 7.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Single root `Dockerfile` with `--target backend` and `--target frontend` for CI/CD.
  - All Docker, DB, Redis, Octane, and app environment variables centralized in root `.env.example`.
  - Expose `backend` and `frontend` only on `127.0.0.1:<port>` while joining an external Caddy Docker network.
  - Production-ready images: Octane FrankenPHP without file-watching, static React SPA served cleanly with SPA fallback.
- **Non-Goals:**
  - Dev hot-reload containers, TLS termination inside containers, or containerizing `mobile/` or future Go service.
- **Anti-Goals:**
  - Exposing MySQL/Redis ports to host, leaking `mobile/` or `vendor/` into build context, or baking secrets into images.

## Constraints
- Backend: PHP `^8.3`, Laravel `^13.17`, `laravel/octane` with FrankenPHP (`dunglas/frankenphp:1-php8.4`).
- Frontend: Node 22 build (`npm ci && npm run build`), served via `caddy:2-alpine` on `:80`.
- Database & Cache: MySQL 8.4 + Redis 7 (`phpredis`).
- Network: Internal bridge network + external `${CADDY_NETWORK:-caddy}` network on `backend` and `frontend`.

## Approaches Considered
1. **Separate Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile`):** Isolated build contexts and layer caches, at the cost of maintaining two Dockerfiles.
2. **Single root `Dockerfile` with multi-target (`backend`, `frontend`) — Chosen:** One Dockerfile for CI/CD (`--target backend` / `--target frontend`), paired with a strict `.dockerignore` to exclude `mobile/`, `.git/`, `node_modules/`, and `backend/vendor/`.

## Architecture & Key Decisions
- **Root `.env.example`:** Single source of truth for `COMPOSE_PROJECT_NAME`, `CADDY_NETWORK`, `BACKEND_PORT`, `FRONTEND_PORT`, `OCTANE_WORKERS`, `OCTANE_MAX_REQUESTS`, `APP_*`, `DB_*`, `DB_ROOT_PASSWORD`, `REDIS_*`, `VITE_APP_NAME`, `VITE_API_URL`.
- **Backend (`Dockerfile` target `backend` + `docker/entrypoint.sh`):**
  - Install `laravel/octane` in `backend/composer.json` and configure `bootstrap/app.php` to trust proxy headers from external Caddy (`trustProxies(at: '*')`).
  - `composer:2` vendor stage + `dunglas/frankenphp:1-php8.4` with `pdo_mysql`, `redis`, `pcntl`, `intl`, `zip`, `bcmath`, `opcache`.
  - Entrypoint runs optional `migrate --force` (controlled by `RUN_MIGRATIONS`), caches config/routes/views when `APP_KEY` is present, and `exec`s `php artisan octane:frankenphp --host=0.0.0.0 --port=8000`.
- **Frontend (`Dockerfile` target `frontend`):**
  - `node:22-alpine` builds `frontend/` with `VITE_*` build args.
  - `caddy:2-alpine` serves `/srv` on `:80` with an inline 4-line `Caddyfile` (`try_files {path} /index.html`) generated in `Dockerfile` (no separate config file).
- **`docker-compose.yml`:**
  - Services: `backend`, `frontend`, `mysql` (`mysql:8.4`), `redis` (`redis:7-alpine`).
  - Ports: `127.0.0.1:${BACKEND_PORT:-8000}:8000` and `127.0.0.1:${FRONTEND_PORT:-3000}:80`.
  - Healthchecks on all four services; persistent volumes for MySQL, Redis, and Laravel storage.
