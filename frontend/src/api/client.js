const API_BASE = '/api';

export function getToken() {
  return localStorage.getItem('otonota_token') || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('otonota_token', token);
  } else {
    localStorage.removeItem('otonota_token');
  }
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  headers['Accept'] = 'application/json';

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    setToken('');
    window.dispatchEvent(new Event('otonota:unauthorized'));
  }
  if (!res.ok) {
    throw new Error(data.message || `Request gagal (${res.status})`);
  }
  return data;
}

export function formatRp(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}
