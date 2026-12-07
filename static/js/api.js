/** REST API client (HttpOnly cookie sessions), formatting, and toast utilities. */

export function clearLegacyAuthStorage() {
  try {
    localStorage.removeItem("sp_auth_token");
    sessionStorage.removeItem("sp_auth_token");
  } catch {
    // Ignore storage access errors
  }
}

export async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  const resp = await fetch(path, {
    method: options.method || "GET",
    headers,
    credentials: "same-origin",
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 401 && !path.startsWith("/api/auth/") && path !== "/api/me") {
      window.dispatchEvent(new CustomEvent("sp:unauthorized"));
    }
    const err = new Error(payload.error || `Request failed (${resp.status})`);
    err.status = resp.status;
    throw err;
  }
  return payload;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function toast(message, kind = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 4200);
}

export function formatMinutes(mins) {
  const m = Math.round(Number(mins) || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem}m` : `${h} hr${h > 1 ? "s" : ""}`;
}

export function formatTime12(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return hhmm || "";
  const [hStr, mStr] = hhmm.split(":");
  let h = parseInt(hStr, 10);
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

export function formatDateTimeReadable(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDateReadable(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function maybeSendBrowserNotification(title, body, enabled) {
  if (!enabled || !("Notification" in window)) return;
  if (Notification.permission === "granted") {
    try {
      new Notification(title, { body });
    } catch {
      // Ignore if blocked by OS/browser policy
    }
  }
}

export const AVATARS = [
  { id: "avatar-1", label: "Indigo Scholar", bg: "linear-gradient(135deg,#6366f1,#8b5cf6)", text: "AS" },
  { id: "avatar-2", label: "Sky Explorer", bg: "linear-gradient(135deg,#3b82f6,#06b6d4)", text: "SP" },
  { id: "avatar-3", label: "Emerald Thinker", bg: "linear-gradient(135deg,#10b981,#3b82f6)", text: "ST" },
  { id: "avatar-4", label: "Sunset Achiever", bg: "linear-gradient(135deg,#f59e0b,#ec4899)", text: "AI" },
];

export function renderAvatar(student, size = 38) {
  const url = student?.avatar_url || "avatar-1";
  const initials = (student?.name || "S")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  if (url.startsWith("data:") || url.startsWith("http")) {
    return `<div class="avatar-circle" style="width:${size}px;height:${size}px;"><img src="${escapeHtml(url)}" alt="Avatar"/></div>`;
  }
  const preset = AVATARS.find((a) => a.id === url) || AVATARS[0];
  return `<div class="avatar-circle" style="width:${size}px;height:${size}px;background:${preset.bg};font-size:${Math.round(size * 0.37)}px;">${escapeHtml(initials)}</div>`;
}

export const STUDY_TECHNIQUES = [
  { id: "pomodoro", label: "Pomodoro Technique", desc: "25 min study, 5 min break, 15 min long break after 4 sessions" },
  { id: "extended_pomodoro", label: "Extended Pomodoro", desc: "50 min study, 10 min break, 20 min long break after 3 sessions" },
  { id: "deep_work", label: "Deep Work", desc: "45–60 min focused study with 10–15 min structured breaks" },
  { id: "active_recall", label: "Active Recall", desc: "30 min concept + self-test recall prompts, 5 min break" },
  { id: "spaced_repetition", label: "Spaced Repetition", desc: "25 min scheduled topic revision at optimal intervals, 5 min break" },
  { id: "ai_recommended", label: "AI Recommended", desc: "Let AI pick the best technique per topic based on score & clarity" },
];

export const STUDY_CONTROL_MODES = [
  { id: "student_controlled", label: "Student Controlled", desc: "AI adjusts topic durations but strictly follows your chosen technique." },
  { id: "ai_assisted", label: "AI Assisted (Default)", desc: "Uses your preference while AI recommends better topic-level techniques you can accept." },
  { id: "fully_adaptive", label: "Fully Adaptive", desc: "AI chooses both study technique and session length based on scores, clarity & exams." },
];

export function renderStudyPrefCards(selectedTech, selectedMode) {
  return `
    <div class="stack" style="gap:14px;">
      <div>
        <div style="font-weight:750;font-size:0.94rem;margin-bottom:4px;">How do you prefer to study?</div>
        <div class="card-subtitle" style="margin-bottom:10px;">Select your study rhythm &amp; automatic break cadence (you can change this anytime).</div>
        <div class="grid-2" style="gap:10px;">
          ${STUDY_TECHNIQUES.map((t) => `
            <button type="button" class="pref-card ${selectedTech === t.id ? "selected" : ""}" data-pick-tech="${t.id}" style="text-align:left;padding:12px 14px;border-radius:13px;border:1.5px solid ${selectedTech === t.id ? "var(--primary)" : "var(--border-strong)"};background:${selectedTech === t.id ? "var(--primary-soft)" : "var(--surface)"};">
              <div style="font-weight:720;font-size:0.88rem;color:${selectedTech === t.id ? "var(--primary)" : "var(--text)"};">${escapeHtml(t.label)}</div>
              <div style="font-size:0.76rem;color:var(--text-secondary);margin-top:3px;">${escapeHtml(t.desc)}</div>
            </button>
          `).join("")}
        </div>
      </div>

      <div>
        <div style="font-weight:750;font-size:0.94rem;margin-bottom:4px;">AI Study Control Level</div>
        <div class="grid-3" style="gap:10px;">
          ${STUDY_CONTROL_MODES.map((m) => `
            <button type="button" class="pref-card ${selectedMode === m.id ? "selected" : ""}" data-pick-mode="${m.id}" style="text-align:left;padding:11px 13px;border-radius:13px;border:1.5px solid ${selectedMode === m.id ? "var(--primary)" : "var(--border-strong)"};background:${selectedMode === m.id ? "var(--primary-soft)" : "var(--surface)"};">
              <div style="font-weight:720;font-size:0.84rem;color:${selectedMode === m.id ? "var(--primary)" : "var(--text)"};">${escapeHtml(m.label)}</div>
              <div style="font-size:0.74rem;color:var(--text-secondary);margin-top:3px;">${escapeHtml(m.desc)}</div>
            </button>
          `).join("")}
        </div>
      </div>
    </div>
  `;
}
