const TOKEN_KEY = 'kvs-admin-token';

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

export class AuthError extends Error {}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (auth) headers.Authorization = `Bearer ${getToken()}`;
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body instanceof FormData ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Is it running?');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && auth) throw new AuthError(data.error || 'Session expired.');
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  login: (password) => request('/api/login', { method: 'POST', body: { password }, auth: false }),
  getContent: () => request('/api/content', { auth: false }),
  saveContent: (content) => request('/api/content', { method: 'PUT', body: content }),
  resetContent: () => request('/api/content/reset', { method: 'POST' }),
  getDraft: () => request('/api/draft').then((r) => r.draft),
  saveDraft: (content) => request('/api/draft', { method: 'PUT', body: content }),
  clearDraft: () => request('/api/draft', { method: 'DELETE' }),
  upload: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/api/upload', { method: 'POST', body: form });
  },
};
