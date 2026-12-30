# CI/CD Setup (GitHub Actions + GHCR + SSH VPS)

Pipeline CI/CD Otonota menggunakan dua workflow GitHub Actions dan overlay production Docker Compose:

- `.github/workflows/ci.yml` — berjalan otomatis di setiap Pull Request ke `master` (dan dipanggil ulang oleh CD).
- `.github/workflows/cd.yml` — berjalan otomatis saat push/merge ke `master` serta mendukung manual trigger & rollback via `workflow_dispatch`.
- `docker-compose.prod.yml` — overlay production untuk menarik image dari GitHub Container Registry (`ghcr.io`).

---

## Ringkasan Alur

1. **Pull Request → `master` (`CI`)**:
   - **Backend**: PHP 8.4, `composer install`, Laravel Pint pada file `backend/**/*.php` yang berubah di PR, dan `php artisan test`.
   - **Frontend**: Node 24, `npm ci`, `npm run lint` (Oxlint), `npm run typecheck`, `npm test`, dan `npm run build`.
   - **Docker**: Verifikasi build multi-target `Dockerfile` (`backend` & `frontend`) tanpa push.
2. **Merge / Push → `master` (`CD`)**:
   - Menjalankan reusable CI (`backend` & `frontend`).
   - Build & push image ke GHCR:
     - `ghcr.io/pradiptaahmad/otonota-backend:sha-<7char>` dan `:latest`
     - `ghcr.io/pradiptaahmad/otonota-frontend:sha-<7char>` dan `:latest`
   - Sinkronisasi `docker-compose.yml` & `docker-compose.prod.yml` ke VPS via `scp`, `docker login` sementara memakai `GITHUB_TOKEN`, pull tag spesifik, jalankan `docker compose up -d --no-build --remove-orphans`, verifikasi status `healthy`, lalu prune image dangling.

---

## Konfigurasi GitHub Repository

### 1. Environment

Buka **Settings → Environments → New environment**, buat environment bernama `production`.
Opsional: aktifkan **Required reviewers** bila ingin persetujuan manual sebelum job `deploy` berjalan.

### 2. Secrets (**Settings → Secrets and variables → Actions → Secrets**)

| Secret | Wajib | Keterangan |
| :--- | :---: | :--- |
| `VPS_HOST` | Ya | IP publik atau domain VPS |
| `VPS_USER` | Ya | User SSH yang memiliki izin akses Docker (anggota grup `docker`) |
| `VPS_SSH_KEY` | Ya | Private key SSH (Ed25519 direkomendasikan) yang public key-nya sudah ada di `~/.ssh/authorized_keys` VPS |
| `VPS_DEPLOY_PATH` | Ya | Direktori deploy di VPS yang berisi `.env`, contoh: `/opt/otonota` |
| `VPS_PORT` | Tidak | Port SSH VPS (default `22`) |

### 3. Variables (**Settings → Secrets and variables → Actions → Variables**)

| Variable | Default | Keterangan |
| :--- | :--- | :--- |
| `VITE_APP_NAME` | `Otonota` | Nama aplikasi saat build frontend Vite |
| `VITE_API_URL` | `""` | Base URL API (biarkan kosong jika memakai reverse proxy same-origin `/api` via Caddy) |

---

## Prasyarat di VPS

1. Docker Engine dan Docker Compose plugin v2 terpasang (`docker compose version`).
2. User SSH (`VPS_USER`) tergabung dalam grup `docker` (`sudo usermod -aG docker <user>`).
3. Network eksternal Caddy sudah dibuat:
   ```bash
   docker network create caddy
   ```
4. File `.env` sudah tersedia di `${VPS_DEPLOY_PATH}/.env` (acuannya `.env.example` di root repo):
   - Pastikan `APP_KEY` terisi.
   - Set `RUN_MIGRATIONS=true` jika ingin migrasi database berjalan otomatis setiap container backend start (ditangani oleh `docker/entrypoint.sh`).

---

## Manual Deploy & Rollback

Untuk re-deploy atau rollback ke versi image sebelumnya tanpa build ulang:

1. Buka tab **Actions → CD → Run workflow**.
2. Isi input **`image_tag`** dengan tag commit tujuan (contoh: `sha-a1b2c3d`, dapat dilihat di tab **Packages** GitHub).
3. Jalankan workflow — job `ci` dan `build-and-push` akan dilewati, dan VPS langsung menarik serta menjalankan tag tersebut.
