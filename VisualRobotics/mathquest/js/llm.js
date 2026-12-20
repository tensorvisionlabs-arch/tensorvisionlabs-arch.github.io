// Talks to the Gemini tutor proxy (services/tutor-worker). The Gemini key stays on the proxy.
// Only the login token is kept, in sessionStorage, so closing the tab logs out. No student data is sent
// apart from the chat text of the current problem.

import { TUTOR_URL } from "./config.js?v=d03fc2bc7f";

const KEY = "mathquest.tutor";

export class GeminiTutor {
  constructor(url = TUTOR_URL, storage = globalThis.sessionStorage) {
    this.url = url.replace(/\/$/, "");
    this.storage = storage;
    this.session = null;
    try {
      const s = JSON.parse(storage?.getItem(KEY) || "null");
      if (s && s.expires > Date.now()) this.session = s;
    } catch { /* ignore */ }
  }
  get available() { return !!this.url; }
  get loggedIn() { return !!this.session && this.session.expires > Date.now(); }
  get center() { return this.session?.center; }

  async login(code) {
    const r = await fetch(`${this.url}/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `Login failed (${r.status})`);
    this.session = data;
    this.storage?.setItem(KEY, JSON.stringify(data));
    return data;
  }

  logout() {
    this.session = null;
    this.storage?.removeItem(KEY);
  }

  /** Returns Gemini's reply, or null when it can't be reached (the caller then uses its built-in hint). */
  async ask(history, prompt) {
    if (!this.loggedIn) return null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      const r = await fetch(`${this.url}/chat`, {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.session.token}` },
        body: JSON.stringify({ history: history.slice(-12), prompt }),
      });
      clearTimeout(timer);
      if (r.status === 401) this.logout();
      if (!r.ok) return null;
      return (await r.json()).text || null;
    } catch {
      return null;
    }
  }
}
