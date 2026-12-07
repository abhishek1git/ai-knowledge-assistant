const BASE = import.meta.env.VITE_API_URL || '';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = 'GET', token, json, form } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}) },
      body: json ? JSON.stringify(json) : form,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error?.code || 'ERROR', data.error?.message || 'Something went wrong.');
  return data;
}

export const api = {
  register: (body) => request('/api/auth/register', { method: 'POST', json: body }),
  login: (body) => request('/api/auth/login', { method: 'POST', json: body }),
  me: (token) => request('/api/auth/me', { token }),
  documents: (token) => request('/api/documents', { token }),
  upload: (token, file) => { const form = new FormData(); form.append('file', file); return request('/api/documents', { method: 'POST', token, form }); },
  deleteDocument: (token, id) => request(`/api/documents/${id}`, { method: 'DELETE', token }),
  async downloadDocument(token, doc) {
    const res = await fetch(`${BASE}/api/documents/${doc.id}/file`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new ApiError(res.status, 'DOWNLOAD', 'Could not download this document.');
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: doc.name });
    a.click();
    URL.revokeObjectURL(url);
  },
  assistant: (token) => request('/api/admin/assistant', { token }),
  regenerate: (token) => request('/api/admin/assistant/regenerate', { method: 'POST', token }),
  usage: (token) => request('/api/admin/usage', { token }),
  publicAssistant: (assistantToken) => request(`/api/public/assistant/${encodeURIComponent(assistantToken)}`),
  ask: (assistantToken, question) => request('/api/ask', { method: 'POST', json: { token: assistantToken, question } }),
};
