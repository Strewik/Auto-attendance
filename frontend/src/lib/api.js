const BASE = "/api/v1/fe";

async function http(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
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

export const api = {
  createSheet: (name, students, modules = []) => http("POST", "/sheets", { name, students, modules }),
  getSheet: (name) => http("GET", `/sheets/${encodeURIComponent(name)}`),
  deleteSheet: (name) => http("DELETE", `/sheets/${encodeURIComponent(name)}`),
  putDayAttendance: (name, date, data, moduleId) => http("PUT", `/sheets/${encodeURIComponent(name)}/dates/${date}/attendance`, { data, moduleId }),
  setSpecialDay: (name, date, type) => http("PATCH", `/sheets/${encodeURIComponent(name)}/dates/${date}/special`, { type }),
  patchStudent: (name, date, studentId, status, moduleId) => http("PATCH", `/sheets/${encodeURIComponent(name)}/dates/${date}/students/${encodeURIComponent(studentId)}`, { status, moduleId }),
  updateModules: (name, modules) => http("PATCH", `/sheets/${encodeURIComponent(name)}/modules`, { modules }),
};

