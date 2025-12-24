const API_BASE = (import.meta.env.VITE_API_BASE || "/api").replace(/\/$/, "");
const USER_KEY = "ff_user_id";
let userId = localStorage.getItem(USER_KEY) || "default";

const setUserId = (next) => {
  userId = next || "default";
  localStorage.setItem(USER_KEY, userId);
};

const handle = async (res) => {
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const msg = data?.error || "request_failed";
    throw new Error(msg);
  }
  return res.json();
};

const withUser = (options = {}) => ({
  ...options,
  headers: { ...(options.headers || {}), "x-user-id": userId }
});

export const api = {
  getUserId() {
    return userId;
  },
  setUserId,
  login(payload) {
    return fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(handle);
  },
  fetchHabits() {
    return fetch(`${API_BASE}/habits`, withUser()).then(handle);
  },
  createHabit(payload) {
    return fetch(`${API_BASE}/habits`, withUser({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })).then(handle);
  },
  updateHabit(id, payload) {
    return fetch(`${API_BASE}/habits/${id}`, withUser({
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })).then(handle);
  },
  deleteHabit(id) {
    return fetch(`${API_BASE}/habits/${id}`, withUser({ method: "DELETE" })).then(handle);
  },
  fetchCheckins(from, to) {
    const params = new URLSearchParams({ from, to });
    return fetch(`${API_BASE}/checkins?${params.toString()}`, withUser()).then(handle);
  },
  createCheckin(payload) {
    return fetch(`${API_BASE}/checkins`, withUser({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })).then(handle);
  },
  updateCheckin(payload) {
    return fetch(`${API_BASE}/checkins`, withUser({
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })).then(handle);
  },
  deleteCheckin(habitId, date) {
    const params = new URLSearchParams({ habitId, date });
    return fetch(`${API_BASE}/checkins?${params.toString()}`, withUser({ method: "DELETE" })).then(handle);
  },
  exportBackup() {
    return fetch(`${API_BASE}/backup`, withUser()).then(handle);
  },
  restoreBackup(payload) {
    return fetch(`${API_BASE}/restore`, withUser({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })).then(handle);
  }
};
