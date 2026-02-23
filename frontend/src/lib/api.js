const BASE_FE = "/api/v1/fe";
const BASE_V1 = "/api/v1";

async function httpFE(method, path, body) {
  const res = await fetch(`${BASE_FE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
      if (data?.details) {
        try { console.error('API validation details:', data.details) } catch {}
      }
    } catch (e) {
      try { const text = await res.text(); console.error('API error body:', text) } catch {}
    }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

async function httpV1(method, path) {
  const url = `${BASE_V1}${path}`;
  const res = await fetch(url, { method });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch (e) {
      try { const text = await res.text(); console.error('API error body:', text) } catch {}
    }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  // FE namespaced endpoints
  createSheet: (name, students, modules = []) => httpFE("POST", "/sheets", { name, students, modules }),
  getSheet: (name) => httpFE("GET", `/sheets/${encodeURIComponent(name)}`),
  deleteSheet: (name) => httpFE("DELETE", `/sheets/${encodeURIComponent(name)}`),
  putDayAttendance: (name, date, data, moduleId) => httpFE("PUT", `/sheets/${encodeURIComponent(name)}/dates/${date}/attendance`, { data, moduleId }),
  clearDay: (name, date, moduleId) => httpFE(
    "DELETE",
    `/sheets/${encodeURIComponent(name)}/dates/${date}/attendance${moduleId ? `?moduleId=${encodeURIComponent(moduleId)}` : ''}`
  ),
setSpecialDay: (name, date, type, moduleId) => httpFE("PATCH", `/sheets/${encodeURIComponent(name)}/dates/${date}/special`, { type, moduleId }),
  patchStudent: (name, date, studentId, status, moduleId) => httpFE("PATCH", `/sheets/${encodeURIComponent(name)}/dates/${date}/students/${encodeURIComponent(studentId)}`, { status, moduleId }),
  updateModules: (name, modules) => httpFE("PATCH", `/sheets/${encodeURIComponent(name)}/modules`, { modules }),

  // Core API endpoints
  listGroups: async (limit = 200) => {
    let cursor = undefined;
    const all = [];
    do {
      const q = `?limit=${encodeURIComponent(limit)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const page = await httpV1("GET", `/groups${q}`);
      if (Array.isArray(page?.data)) all.push(...page.data);
      cursor = page?.nextCursor || undefined;
    } while (cursor);
    return all;
  },
};

