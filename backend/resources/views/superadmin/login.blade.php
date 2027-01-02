<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Superadmin Login — Otonota</title>
    <style>
        *, *::before, *::after { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #FAF2E7;
            color: #1E261F;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 16px;
        }
        .card {
            width: 100%;
            max-width: 420px;
            background: #FDFAF5;
            border: 1px solid #E5DFD3;
            border-radius: 16px;
            padding: 32px 28px;
            box-shadow: 0 4px 20px rgba(30, 38, 31, 0.06);
        }
        .badge {
            display: inline-block;
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.05em;
            text-transform: uppercase;
            color: #1E261F;
            background: #E5EFE7;
            border: 1px solid #E5DFD3;
            padding: 4px 10px;
            border-radius: 999px;
            margin-bottom: 12px;
        }
        h1 {
            margin: 0 0 8px;
            font-size: 22px;
            font-weight: 700;
            color: #1E261F;
        }
        .subtitle {
            margin: 0 0 24px;
            font-size: 13px;
            line-height: 1.5;
            color: #5A665C;
        }
        .alert-error {
            background: #fef2f2;
            border: 1px solid #fecaca;
            color: #991b1b;
            padding: 12px 14px;
            border-radius: 10px;
            font-size: 13px;
            margin-bottom: 20px;
        }
        .field { margin-bottom: 16px; }
        label {
            display: block;
            font-size: 13px;
            font-weight: 600;
            color: #1E261F;
            margin-bottom: 6px;
        }
        input {
            width: 100%;
            min-height: 44px;
            padding: 10px 12px;
            font-size: 14px;
            border: 1px solid #E5DFD3;
            border-radius: 10px;
            color: #1E261F;
            background: #FAF2E7;
        }
        input:focus {
            outline: 2px solid #7A9F64;
            outline-offset: 1px;
            background: #FDFAF5;
        }
        button {
            width: 100%;
            min-height: 44px;
            margin-top: 8px;
            border: 0;
            border-radius: 10px;
            background: #9ABD85;
            color: #1E261F;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
        }
        button:hover { background: #7A9F64; }
        button:focus-visible { outline: 3px solid #7A9F64; outline-offset: 2px; }
        .footer-note {
            margin-top: 20px;
            font-size: 12px;
            color: #5A665C;
            text-align: center;
        }
    </style>
</head>
<body>
    <main class="card">
        <span class="badge">Portal Terisolasi</span>
        <h1>Login Superadmin</h1>
        <p class="subtitle">Masuk khusus pengelola platform Otonota untuk mengatur fitur multi-client dan audit log agen AI.</p>

        @if ($errors->any())
            <div class="alert-error" role="alert">
                {{ $errors->first() }}
            </div>
        @endif

        <form method="POST" action="{{ route('superadmin.login.submit') }}">
            @csrf
            <div class="field">
                <label for="username">Username atau Email</label>
                <input
                    id="username"
                    name="username"
                    type="text"
                    value="{{ old('username') }}"
                    placeholder="otonota"
                    autocomplete="username"
                    required
                    autofocus
                >
            </div>
            <div class="field">
                <label for="password">Password</label>
                <input
                    id="password"
                    name="password"
                    type="password"
                    placeholder="Masukkan password superadmin"
                    autocomplete="current-password"
                    required
                >
            </div>
            <button type="submit">Masuk ke Superadmin</button>
        </form>

        <p class="footer-note">Akun pegawai &amp; admin toko tidak dapat mengakses rute ini dari halaman login biasa.</p>
    </main>
</body>
</html>
