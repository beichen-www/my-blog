const TOKEN_KEY = 'blog_token';
const USER_KEY = 'blog_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user || {}));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || '{}');
  } catch {
    return {};
  }
}

async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = `Bearer ${getToken()}`;

  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    if (res.status === 401 && auth) clearSession();
    throw new Error((data && data.error) || `请求失败（${res.status}）`);
  }
  return data;
}

export const api = {
  login: (username, password) =>
    request('/api/auth/login', { method: 'POST', body: { username, password } }),
  me: () => request('/api/auth/me', { auth: true }),

  listPosts: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    ).toString();
    return request(`/api/posts${qs ? `?${qs}` : ''}`);
  },
  getPost: (slug) => request(`/api/posts/${encodeURIComponent(slug)}`),
  tags: () => request('/api/tags'),

  adminList: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    ).toString();
    return request(`/api/admin/posts${qs ? `?${qs}` : ''}`, { auth: true });
  },
  adminGet: (id) => request(`/api/admin/posts/${id}`, { auth: true }),
  adminCreate: (payload) => request('/api/admin/posts', { method: 'POST', body: payload, auth: true }),
  adminUpdate: (id, payload) =>
    request(`/api/admin/posts/${id}`, { method: 'PUT', body: payload, auth: true }),
  adminDelete: (id) => request(`/api/admin/posts/${id}`, { method: 'DELETE', auth: true }),
  changePassword: (password) =>
    request('/api/admin/password', { method: 'POST', body: { password }, auth: true }),
};
