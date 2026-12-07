/** Study Planner Main SPA Shell, Verified Session Bootstrap, URL Router, and Notification Center. */
import { api, clearLegacyAuthStorage, escapeHtml, formatDateTimeReadable, maybeSendBrowserNotification, renderAvatar, toast } from "./api.js";
import { icon } from "./icons.js";
import { renderAssignmentsView } from "./views/assignments.js";
import {
  renderForgotPasswordView,
  renderOnboardingView,
  renderResetPasswordView,
  renderSignInView,
  renderSignUpView,
} from "./views/auth.js";
import { renderCoursesView } from "./views/courses.js";
import { renderDashboardView } from "./views/dashboard.js";
import { renderLandingView } from "./views/landing.js";
import { renderPlannerView } from "./views/planner.js";
import { renderProfileView, renderSettingsView } from "./views/profile_settings.js";
import { renderProgressView } from "./views/progress.js";
import { renderTestsQuizzesView } from "./views/tests_quizzes.js";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", subtitle: "Your daily adaptive study overview", icon: "dashboard" },
  { id: "courses", label: "Courses", subtitle: "Subjects, topics & mastery tracking", icon: "courses" },
  { id: "planner", label: "Planner", subtitle: "Daily & weekly adaptive timetable", icon: "planner" },
  { id: "assignments", label: "Assignments", subtitle: "Deadlines & submission reminders", icon: "assignments" },
  { id: "tests", label: "Tests & Quizzes", subtitle: "Exams, AI mock tests & topic analysis", icon: "tests" },
  { id: "progress", label: "Progress", subtitle: "Multi-quiz topic trends & AI insights", icon: "progress" },
  { id: "profile", label: "Profile", subtitle: "Academic info & daily study hours", icon: "profile" },
  { id: "settings", label: "Settings", subtitle: "Notifications & account preferences", icon: "settings" },
];

const PROTECTED_PAGES = new Set([...NAV_ITEMS.map((n) => n.id), "analytics"]);
const appRoot = document.getElementById("app");

const state = {
  student: null,
  route: "/",
  page: "dashboard",
  pageParams: {},
  notifications: [],
  unreadCount: 0,
  notifOpen: false,
  mobileMenuOpen: false,
  pollTimer: null,
};

function updateNotificationsCache(list, unreadCount, newlyTriggered = []) {
  state.notifications = list || [];
  state.unreadCount = unreadCount || 0;
  const badge = document.getElementById("notif-badge");
  if (badge) {
    badge.textContent = state.unreadCount;
    badge.style.display = state.unreadCount > 0 ? "grid" : "none";
  }
  if (newlyTriggered && newlyTriggered.length) {
    const browserEnabled = state.student?.notification_prefs?.browser;
    newlyTriggered.forEach((n) => {
      toast(`${n.title}: ${n.message}`, "info");
      maybeSendBrowserNotification(n.title, n.message, browserEnabled);
    });
  }
}

async function pollNotifications() {
  if (!state.student) return;
  try {
    const res = await api("/api/notifications");
    updateNotificationsCache(res.notifications, res.unread_count, res.newly_triggered);
    if (state.notifOpen) renderNotifDropdown();
  } catch {
    // Handled globally if 401
  }
}

function renderNotifDropdown() {
  const drop = document.getElementById("notif-dropdown");
  if (!drop) return;
  if (!state.notifOpen) {
    drop.style.display = "none";
    return;
  }
  drop.style.display = "block";
  drop.innerHTML = `
    <div class="between" style="padding:12px 15px;border-bottom:1px solid var(--border);">
      <strong style="font-size:0.92rem;">Notifications (${state.unreadCount} unread)</strong>
      <button id="mark-all-read" style="font-size:0.78rem;color:var(--primary);font-weight:650;">Mark all read</button>
    </div>
    <div class="notif-list">
      ${state.notifications.length ? state.notifications.map((n) => {
        const badgeCls = n.kind === "assignment" ? "pill-warning" : n.kind === "exam" ? "pill-danger" : n.kind === "timetable" ? "pill-violet" : "pill-blue";
        return `
          <div class="notif-item ${n.is_read ? "" : "unread"}" data-notif-id="${n.id}" data-link="${escapeHtml(n.link_page || "dashboard")}">
            <div style="flex:1;">
              <div class="between" style="margin-bottom:3px;">
                <span class="pill ${badgeCls}" style="font-size:0.68rem;padding:2px 7px;">${escapeHtml(n.title)}</span>
                <span style="font-size:0.7rem;color:var(--text-muted);">${formatDateTimeReadable(n.created_at)}</span>
              </div>
              <div style="font-size:0.82rem;color:var(--text-secondary);">${escapeHtml(n.message)}</div>
            </div>
          </div>
        `;
      }).join("") : `<div style="padding:24px;text-align:center;color:var(--text-muted);font-size:0.85rem;">No notifications yet.</div>`}
    </div>
  `;

  drop.querySelector("#mark-all-read")?.addEventListener("click", async (e) => {
    e.stopPropagation();
    await api("/api/notifications/read", { method: "POST", body: {} });
    await pollNotifications();
    renderNotifDropdown();
  });

  drop.querySelectorAll("[data-notif-id]").forEach((el) => {
    el.addEventListener("click", async () => {
      await api("/api/notifications/read", { method: "POST", body: { id: Number(el.dataset.notifId) } });
      state.notifOpen = false;
      renderNotifDropdown();
      navigate(el.dataset.link || "dashboard");
    });
  });
}

function navigateToRoute(urlPath, replace = false) {
  if (replace) {
    window.history.replaceState({}, "", urlPath);
  } else if (window.location.pathname + window.location.search !== urlPath) {
    window.history.pushState({}, "", urlPath);
  }
  state.route = window.location.pathname;
  state.mobileMenuOpen = false;
  renderRoute();
}

function navigate(pageId, params = {}) {
  const normalized = pageId === "analytics" ? "progress" : pageId;
  const target = NAV_ITEMS.some((n) => n.id === normalized) ? normalized : "dashboard";
  state.page = target;
  state.pageParams = params;
  navigateToRoute(pageId === "analytics" ? "/analytics" : `/${target}`);
}

function renderRoute() {
  const path = window.location.pathname || "/";
  const searchParams = new URLSearchParams(window.location.search);
  const cleanSegment = path.replace(/^\/+|\/+$/g, "");

  if (cleanSegment === "reset-password") {
    const resetToken = searchParams.get("token") || "";
    renderResetPasswordView(appRoot, resetToken, navigateToRoute);
    return;
  }

  // Unauthenticated visitor guard
  if (!state.student) {
    if (cleanSegment === "login" || cleanSegment === "signin") {
      if (cleanSegment === "signin") window.history.replaceState({}, "", "/login");
      renderSignInView(appRoot, navigateToRoute, onAuthSuccess);
      return;
    }
    if (cleanSegment === "signup") {
      renderSignUpView(appRoot, navigateToRoute, onAuthSuccess);
      return;
    }
    if (cleanSegment === "forgot-password") {
      renderForgotPasswordView(appRoot, navigateToRoute);
      return;
    }
    if (cleanSegment === "onboarding" || PROTECTED_PAGES.has(cleanSegment)) {
      toast("Please sign in to access your Study Planner workspace.", "info");
      window.history.replaceState({}, "", "/login");
      renderSignInView(appRoot, navigateToRoute, onAuthSuccess);
      return;
    }
    if (cleanSegment !== "") {
      window.history.replaceState({}, "", "/");
    }
    renderLandingView(appRoot, navigateToRoute);
    return;
  }

  // Authenticated but onboarding incomplete -> enforce onboarding before dashboard
  if (!state.student.onboarded) {
    if (cleanSegment !== "onboarding") {
      window.history.replaceState({}, "", "/onboarding");
    }
    renderOnboardingView(appRoot, state.student, async (updatedStudent) => {
      state.student = updatedStudent;
      await pollNotifications();
      navigate("dashboard");
    });
    return;
  }

  // Authenticated & onboarded user visiting public/auth routes -> redirect to /dashboard
  if (["", "login", "signin", "signup", "forgot-password", "onboarding"].includes(cleanSegment)) {
    window.history.replaceState({}, "", "/dashboard");
    state.page = "dashboard";
  } else if (cleanSegment === "analytics") {
    state.page = "progress";
  } else if (PROTECTED_PAGES.has(cleanSegment)) {
    state.page = cleanSegment;
  } else {
    window.history.replaceState({}, "", "/dashboard");
    state.page = "dashboard";
  }

  renderProtectedAppShell();
}

async function onAuthSuccess(student) {
  state.student = student;
  if (!student.onboarded) {
    navigateToRoute("/onboarding", true);
  } else {
    await pollNotifications();
    navigate("dashboard");
  }
}

function renderProtectedAppShell() {
  const currentNav = NAV_ITEMS.find((n) => n.id === state.page) || NAV_ITEMS[0];

  appRoot.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar ${state.mobileMenuOpen ? "open" : ""}" id="sidebar">
        <div class="brand">
          <div class="brand-logo">${icon("logo", 20)}</div>
          <div>
            <div class="brand-title">Study Planner</div>
            <div class="brand-sub">Adaptive AI System</div>
          </div>
        </div>

        <nav class="nav-list">
          ${NAV_ITEMS.map(
            (item) => `
            <button class="nav-item ${state.page === item.id ? "active" : ""}" data-nav="${item.id}">
              ${icon(item.icon, 19)}
              <span>${item.label}</span>
            </button>
          `
          ).join("")}
        </nav>

        <div class="sidebar-footer">
          <div class="sidebar-user">
            ${renderAvatar(state.student, 36)}
            <div style="min-width:0;flex:1;">
              <div style="font-weight:700;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(state.student.name)}</div>
              <div style="font-size:0.73rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(state.student.academic_year || "Student")}</div>
            </div>
          </div>
          <button class="nav-item" id="btn-logout" style="color:var(--danger);">
            ${icon("logout", 18)}
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <button class="mobile-menu-btn" id="btn-mobile-menu" aria-label="Menu">${icon("menu", 20)}</button>
            <div class="page-title-wrap">
              <h1>${escapeHtml(currentNav.label)}</h1>
              <p>${escapeHtml(currentNav.subtitle)}</p>
            </div>
          </div>

          <div class="topbar-actions">
            <button class="btn btn-sm btn-soft" id="topbar-quick-quiz">${icon("sparkles", 14)} Mock Quiz</button>
            <button class="icon-btn" id="btn-notif-bell" aria-label="Notifications">
              ${icon("bell", 18)}
              <span class="badge-count" id="notif-badge" style="display:${state.unreadCount > 0 ? "grid" : "none"};">${state.unreadCount}</span>
            </button>
            <div class="notif-dropdown" id="notif-dropdown" style="display:none;"></div>
          </div>
        </header>

        <main class="content-container" id="page-content"></main>
      </div>

      <nav class="mobile-bottom-nav">
        ${["dashboard", "courses", "planner", "assignments", "tests"].map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id);
          return `
            <button class="mobile-bottom-btn ${state.page === id ? "active" : ""}" data-nav="${id}">
              ${icon(item.icon, 19)}
              <span>${id === "tests" ? "Quizzes" : item.label}</span>
            </button>
          `;
        }).join("")}
      </nav>
    </div>
  `;

  appRoot.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.nav));
  });

  appRoot.querySelector("#btn-mobile-menu")?.addEventListener("click", () => {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    appRoot.querySelector("#sidebar")?.classList.toggle("open", state.mobileMenuOpen);
  });

  appRoot.querySelector("#topbar-quick-quiz")?.addEventListener("click", () => navigate("tests"));

  appRoot.querySelector("#btn-notif-bell")?.addEventListener("click", async (e) => {
    e.stopPropagation();
    state.notifOpen = !state.notifOpen;
    if (state.notifOpen) await pollNotifications();
    renderNotifDropdown();
  });

  appRoot.querySelector("#btn-logout")?.addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    clearLegacyAuthStorage();
    state.student = null;
    state.notifications = [];
    state.unreadCount = 0;
    toast("You have been signed out.", "info");
    navigateToRoute("/", true);
  });

  const ctx = {
    student: state.student,
    setStudent: (s) => {
      state.student = s;
    },
    navigate,
    updateNotificationsCache,
  };

  const pageEl = document.getElementById("page-content");
  if (state.page === "dashboard") renderDashboardView(pageEl, ctx);
  else if (state.page === "courses") renderCoursesView(pageEl, ctx);
  else if (state.page === "planner") renderPlannerView(pageEl, ctx);
  else if (state.page === "assignments") renderAssignmentsView(pageEl, ctx);
  else if (state.page === "tests") renderTestsQuizzesView(pageEl, ctx, state.pageParams);
  else if (state.page === "progress") renderProgressView(pageEl, ctx);
  else if (state.page === "profile") renderProfileView(pageEl, ctx);
  else if (state.page === "settings") renderSettingsView(pageEl, ctx);
}

window.addEventListener("popstate", () => {
  renderRoute();
});

window.addEventListener("sp:unauthorized", () => {
  clearLegacyAuthStorage();
  state.student = null;
  state.notifications = [];
  state.unreadCount = 0;
  navigateToRoute("/login", true);
});

document.addEventListener("click", (e) => {
  if (state.notifOpen && !e.target.closest("#notif-dropdown") && !e.target.closest("#btn-notif-bell")) {
    state.notifOpen = false;
    renderNotifDropdown();
  }
});

async function bootstrap() {
  clearLegacyAuthStorage();
  try {
    const me = await api("/api/me");
    state.student = me.student;
    await pollNotifications();
  } catch {
    state.student = null;
  }
  renderRoute();
  if (state.pollTimer) clearInterval(state.pollTimer);
  state.pollTimer = setInterval(pollNotifications, 30000);
}

bootstrap();
