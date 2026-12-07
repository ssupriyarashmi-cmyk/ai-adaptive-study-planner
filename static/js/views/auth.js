/** Separate Sign Up, Sign In, Forgot Password, Reset Password & 4-Step Onboarding Wizard. */
import { api, AVATARS, escapeHtml, formatTime12, renderStudyPrefCards, STUDY_CONTROL_MODES, STUDY_TECHNIQUES, toast } from "../api.js";
import { icon } from "../icons.js";

function authSplitShell(title, subtitle, formHtml, navigateToRoute) {
  return `
    <div class="auth-screen">
      <div class="auth-hero">
        <div>
          <a href="/" data-route="/" class="row" style="gap:12px;margin-bottom:32px;color:#fff;">
            <div class="brand-logo" style="background:rgba(255,255,255,0.2);box-shadow:none;">${icon("logo", 22)}</div>
            <div>
              <div style="font-weight:750;font-size:1.15rem;">Study Planner</div>
              <div style="font-size:0.8rem;opacity:0.85;">AI-Powered Adaptive Study System</div>
            </div>
          </a>
          <h1>Study Smarter.<br/>Improve Faster.</h1>
          <p style="font-size:1rem;opacity:0.92;max-width:460px;line-height:1.6;">
            Plan your subjects, take topic-level mock quizzes, and watch your timetable automatically adapt around your weak areas and upcoming exams.
          </p>
        </div>

        <div class="stack" style="gap:14px;margin-top:28px;">
          <div style="background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.22);border-radius:18px;padding:18px;">
            <div style="font-weight:700;font-size:0.92rem;margin-bottom:10px;">Adaptive Study Loop</div>
            <div class="loop-pills">
              <span class="loop-step">Plan</span><span class="loop-arrow">&rarr;</span>
              <span class="loop-step">Study</span><span class="loop-arrow">&rarr;</span>
              <span class="loop-step">Test</span><span class="loop-arrow">&rarr;</span>
              <span class="loop-step">Analyze</span><span class="loop-arrow">&rarr;</span>
              <span class="loop-step">Adapt</span>
            </div>
          </div>
          <div style="background:rgba(255,255,255,0.11);border:1px solid rgba(255,255,255,0.18);border-radius:16px;padding:14px;font-size:0.84rem;">
            <strong>Personalized to your account:</strong> Your courses, mock quiz scores, assignment reminders, and adaptive timetable are saved privately to your student profile.
          </div>
        </div>
      </div>

      <div class="auth-panel">
        <div class="auth-card">
          <div style="margin-bottom:20px;">
            <a href="/" data-route="/" style="font-size:0.8rem;font-weight:650;color:var(--text-muted);">&larr; Back to Home</a>
            <h2 style="font-size:1.42rem;font-weight:800;margin-top:8px;">${title}</h2>
            <p class="card-subtitle" style="margin-top:3px;">${subtitle}</p>
          </div>
          ${formHtml}
        </div>
      </div>
    </div>
  `;
}

function wirePasswordToggles(container) {
  container.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.togglePw;
      const input = container.querySelector(`#${targetId}`);
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.innerHTML = icon(showing ? "eye" : "eyeOff", 17);
      btn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    });
  });
}

function wireRouteLinks(container, navigateToRoute) {
  container.querySelectorAll("[data-route]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigateToRoute(el.dataset.route);
    });
  });
}

export function renderSignUpView(container, navigateToRoute, onAuthenticated) {
  const formHtml = `
    <form id="signup-form" class="form-grid" novalidate>
      <div id="signup-alert"></div>
      <div class="field">
        <label for="su-name">Full Name</label>
        <input class="input" id="su-name" name="name" placeholder="Enter your full name" required />
        <div class="field-error" id="err-su-name"></div>
      </div>
      <div class="field">
        <label for="su-email">Email Address</label>
        <input class="input" id="su-email" type="email" name="email" placeholder="you@university.edu" required />
        <div class="field-error" id="err-su-email"></div>
      </div>
      <div class="field">
        <label for="su-password">Password</label>
        <div class="pw-wrap">
          <input class="input" id="su-password" type="password" name="password" placeholder="Minimum 6 characters" required />
          <button type="button" class="pw-toggle" data-toggle-pw="su-password" aria-label="Show password">${icon("eye", 17)}</button>
        </div>
        <div class="field-error" id="err-su-password"></div>
      </div>
      <div class="field">
        <label for="su-confirm">Confirm Password</label>
        <div class="pw-wrap">
          <input class="input" id="su-confirm" type="password" name="confirm_password" placeholder="Re-enter your password" required />
          <button type="button" class="pw-toggle" data-toggle-pw="su-confirm" aria-label="Show password">${icon("eye", 17)}</button>
        </div>
        <div class="field-error" id="err-su-confirm"></div>
      </div>

      <label class="row" style="gap:9px;font-size:0.84rem;color:var(--text-secondary);cursor:pointer;align-items:flex-start;">
        <input type="checkbox" id="su-terms" name="terms" style="margin-top:3px;accent-color:var(--primary);" />
        <span>I agree to the <strong>Terms and Conditions</strong> and Privacy Policy.</span>
      </label>
      <div class="field-error" id="err-su-terms"></div>

      <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Create Account</button>

      <div style="text-align:center;font-size:0.86rem;color:var(--text-secondary);margin-top:6px;">
        Already have an account? <a href="/login" data-route="/login" style="font-weight:700;">Sign In</a>
      </div>
    </form>
  `;

  container.innerHTML = authSplitShell(
    "Create your student account",
    "Start your personalized adaptive study journey in under 2 minutes.",
    formHtml,
    navigateToRoute
  );

  wirePasswordToggles(container);
  wireRouteLinks(container, navigateToRoute);

  container.querySelector("#signup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertBox = container.querySelector("#signup-alert");
    alertBox.innerHTML = "";
    ["name", "email", "password", "confirm", "terms"].forEach((k) => {
      container.querySelector(`#err-su-${k}`).textContent = "";
    });

    const name = container.querySelector("#su-name").value.trim();
    const email = container.querySelector("#su-email").value.trim();
    const password = container.querySelector("#su-password").value;
    const confirm = container.querySelector("#su-confirm").value;
    const terms = container.querySelector("#su-terms").checked;

    let valid = true;
    if (name.length < 2) {
      container.querySelector("#err-su-name").textContent = "Please enter your full name (at least 2 characters).";
      valid = false;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      container.querySelector("#err-su-email").textContent = "Please enter a valid email address.";
      valid = false;
    }
    if (password.length < 6) {
      container.querySelector("#err-su-password").textContent = "Password must be at least 6 characters.";
      valid = false;
    }
    if (password !== confirm) {
      container.querySelector("#err-su-confirm").textContent = "Passwords do not match.";
      valid = false;
    }
    if (!terms) {
      container.querySelector("#err-su-terms").textContent = "Please accept the Terms and Conditions to continue.";
      valid = false;
    }
    if (!valid) return;

    try {
      const res = await api("/api/auth/register", {
        method: "POST",
        body: { name, email, password, confirm_password: confirm, terms_accepted: true },
      });
      toast("Account created! Complete your quick onboarding setup.", "success");
      onAuthenticated(res.student);
    } catch (err) {
      alertBox.innerHTML = `<div class="alert-banner error">${escapeHtml(err.message)}</div>`;
    }
  });
}

export function renderSignInView(container, navigateToRoute, onAuthenticated) {
  const formHtml = `
    <form id="signin-form" class="form-grid" novalidate>
      <div id="signin-alert"></div>
      <div class="field">
        <label for="si-email">Email Address</label>
        <input class="input" id="si-email" type="email" name="email" placeholder="you@university.edu" required />
        <div class="field-error" id="err-si-email"></div>
      </div>
      <div class="field">
        <label for="si-password">Password</label>
        <div class="pw-wrap">
          <input class="input" id="si-password" type="password" name="password" placeholder="Enter your password" required />
          <button type="button" class="pw-toggle" data-toggle-pw="si-password" aria-label="Show password">${icon("eye", 17)}</button>
        </div>
        <div class="field-error" id="err-si-password"></div>
      </div>

      <div class="between" style="font-size:0.84rem;">
        <label class="row" style="gap:7px;cursor:pointer;color:var(--text-secondary);">
          <input type="checkbox" id="si-remember" checked style="accent-color:var(--primary);" />
          <span>Remember me</span>
        </label>
        <a href="/forgot-password" data-route="/forgot-password" style="font-weight:650;">Forgot Password?</a>
      </div>

      <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Sign In</button>

      <div style="text-align:center;font-size:0.86rem;color:var(--text-secondary);margin-top:6px;">
        New to Study Planner? <a href="/signup" data-route="/signup" style="font-weight:700;">Create Account</a>
      </div>
    </form>
  `;

  container.innerHTML = authSplitShell(
    "Sign in to your account",
    "Welcome back! Enter your credentials to access your study plan.",
    formHtml,
    navigateToRoute
  );

  wirePasswordToggles(container);
  wireRouteLinks(container, navigateToRoute);

  container.querySelector("#signin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertBox = container.querySelector("#signin-alert");
    alertBox.innerHTML = "";
    container.querySelector("#err-si-email").textContent = "";
    container.querySelector("#err-si-password").textContent = "";

    const email = container.querySelector("#si-email").value.trim();
    const password = container.querySelector("#si-password").value;
    const rememberMe = container.querySelector("#si-remember").checked;

    let valid = true;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      container.querySelector("#err-si-email").textContent = "Please enter a valid email address.";
      valid = false;
    }
    if (!password) {
      container.querySelector("#err-si-password").textContent = "Please enter your password.";
      valid = false;
    }
    if (!valid) return;

    try {
      const res = await api("/api/auth/login", {
        method: "POST",
        body: { email, password, remember_me: rememberMe },
      });
      toast(`Welcome back, ${res.student.name}!`, "success");
      onAuthenticated(res.student);
    } catch (err) {
      alertBox.innerHTML = `<div class="alert-banner error">${escapeHtml(err.message)}</div>`;
    }
  });
}

export function renderForgotPasswordView(container, navigateToRoute) {
  const formHtml = `
    <form id="forgot-form" class="form-grid" novalidate>
      <div id="forgot-alert"></div>
      <div class="field">
        <label for="fp-email">Registered Email Address</label>
        <input class="input" id="fp-email" type="email" name="email" placeholder="you@university.edu" required />
        <div class="field-error" id="err-fp-email"></div>
      </div>

      <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Send Password Reset Link</button>

      <div id="reset-link-box"></div>

      <div style="text-align:center;font-size:0.86rem;color:var(--text-secondary);margin-top:6px;">
        Remembered your password? <a href="/login" data-route="/login" style="font-weight:700;">Back to Sign In</a>
      </div>
    </form>
  `;

  container.innerHTML = authSplitShell(
    "Forgot your password?",
    "Enter your registered email address and we'll send you a secure reset link.",
    formHtml,
    navigateToRoute
  );
  wireRouteLinks(container, navigateToRoute);

  container.querySelector("#forgot-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertBox = container.querySelector("#forgot-alert");
    const linkBox = container.querySelector("#reset-link-box");
    const errEl = container.querySelector("#err-fp-email");
    alertBox.innerHTML = "";
    linkBox.innerHTML = "";
    errEl.textContent = "";

    const email = container.querySelector("#fp-email").value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      errEl.textContent = "Please enter a valid registered email address.";
      return;
    }

    try {
      const res = await api("/api/auth/forgot-password", { method: "POST", body: { email } });
      alertBox.innerHTML = `<div class="alert-banner success">${escapeHtml(res.message)}</div>`;
      if (res.reset_url) {
        linkBox.innerHTML = `
          <div style="padding:14px;border-radius:14px;background:var(--primary-soft);border:1px solid #c7d2fe;">
            <div style="font-size:0.8rem;font-weight:750;color:var(--primary);margin-bottom:6px;">
              Password Reset Email Link (expires in ${res.expires_minutes || 30} minutes)
            </div>
            <button type="button" id="open-reset-link" class="btn btn-primary btn-sm" style="width:100%;">
              Open Reset Password Link &rarr;
            </button>
          </div>
        `;
        linkBox.querySelector("#open-reset-link").addEventListener("click", () => {
          navigateToRoute(res.reset_url);
        });
      }
    } catch (err) {
      alertBox.innerHTML = `<div class="alert-banner error">${escapeHtml(err.message)}</div>`;
    }
  });
}

export async function renderResetPasswordView(container, resetToken, navigateToRoute) {
  container.innerHTML = authSplitShell(
    "Set a new password",
    "Validating your password reset link...",
    `<div style="padding:18px 0;color:var(--text-muted);">Checking reset token...</div>`,
    navigateToRoute
  );
  wireRouteLinks(container, navigateToRoute);

  let verifyRes;
  try {
    verifyRes = await api("/api/auth/verify-reset-token", { method: "POST", body: { token: resetToken } });
  } catch (err) {
    container.innerHTML = authSplitShell(
      "Reset link invalid or expired",
      "Please request a fresh password reset link.",
      `
        <div class="alert-banner error" style="margin-bottom:16px;">${escapeHtml(err.message)}</div>
        <button type="button" class="btn btn-primary" style="width:100%;" data-route="/forgot-password">Request New Reset Link</button>
      `,
      navigateToRoute
    );
    wireRouteLinks(container, navigateToRoute);
    return;
  }

  const formHtml = `
    <form id="reset-pw-form" class="form-grid" novalidate>
      <div id="reset-alert"></div>
      <div style="font-size:0.84rem;color:var(--text-secondary);background:var(--surface-subtle);padding:10px 12px;border-radius:10px;border:1px solid var(--border);">
        Resetting password for <strong>${escapeHtml(verifyRes.email)}</strong>
      </div>
      <div class="field">
        <label for="rp-pw">New Password</label>
        <div class="pw-wrap">
          <input class="input" id="rp-pw" type="password" placeholder="Minimum 6 characters" required />
          <button type="button" class="pw-toggle" data-toggle-pw="rp-pw" aria-label="Show password">${icon("eye", 17)}</button>
        </div>
        <div class="field-error" id="err-rp-pw"></div>
      </div>
      <div class="field">
        <label for="rp-confirm">Confirm New Password</label>
        <div class="pw-wrap">
          <input class="input" id="rp-confirm" type="password" placeholder="Re-enter new password" required />
          <button type="button" class="pw-toggle" data-toggle-pw="rp-confirm" aria-label="Show password">${icon("eye", 17)}</button>
        </div>
        <div class="field-error" id="err-rp-confirm"></div>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Save New Password</button>
    </form>
  `;

  container.innerHTML = authSplitShell(
    "Create new password",
    "Choose a strong password for your Study Planner account.",
    formHtml,
    navigateToRoute
  );
  wirePasswordToggles(container);
  wireRouteLinks(container, navigateToRoute);

  container.querySelector("#reset-pw-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertBox = container.querySelector("#reset-alert");
    alertBox.innerHTML = "";
    container.querySelector("#err-rp-pw").textContent = "";
    container.querySelector("#err-rp-confirm").textContent = "";

    const newPassword = container.querySelector("#rp-pw").value;
    const confirmPassword = container.querySelector("#rp-confirm").value;
    if (newPassword.length < 6) {
      container.querySelector("#err-rp-pw").textContent = "New password must be at least 6 characters.";
      return;
    }
    if (newPassword !== confirmPassword) {
      container.querySelector("#err-rp-confirm").textContent = "Passwords do not match.";
      return;
    }

    try {
      const res = await api("/api/auth/reset-password", {
        method: "POST",
        body: { token: resetToken, new_password: newPassword, confirm_password: confirmPassword },
      });
      toast(res.message, "success");
      navigateToRoute("/login");
    } catch (err) {
      alertBox.innerHTML = `<div class="alert-banner error">${escapeHtml(err.message)}</div>`;
    }
  });
}

const DEFAULT_SUBJECT_TEMPLATES = [
  { name: "Mathematics", topics: ["Trigonometry", "Differential Calculus", "Linear Algebra", "Probability"] },
  { name: "Physics", topics: ["Mechanics", "Electromagnetism", "Optics"] },
  { name: "Chemistry", topics: ["Atomic Structure", "Chemical Bonding", "Thermodynamics", "Organic Chemistry"] },
  { name: "Biology", topics: ["Cell Biology", "Genetics", "Human Physiology"] },
  { name: "Computer Science", topics: ["Data Structures", "Algorithms", "Database Systems"] },
];

export function renderOnboardingView(container, student, onComplete) {
  let step = 1;
  const formState = {
    name: student.name || "",
    academic_year: student.academic_year || "",
    college: student.college || "",
    course_program: student.course_program || "",
    avatar_url: student.avatar_url || "avatar-1",
    hours: Math.max(1, Math.round((student.daily_study_minutes || 180) / 60)),
    preferred_start_time: student.preferred_start_time || "18:00",
    preferred_end_time: student.preferred_end_time || "21:45",
    study_technique: student.study_technique || "ai_recommended",
    study_control_mode: student.study_control_mode || "ai_assisted",
    subjects: [
      { name: "Mathematics", topics: ["Trigonometry", "Differential Calculus"], importance: "High" },
      { name: "Chemistry", topics: ["Atomic Structure", "Chemical Bonding", "Thermodynamics"], importance: "High" },
    ],
  };

  function draw() {
    const stepsMeta = [
      { num: 1, title: "Personal Details" },
      { num: 2, title: "Subjects & Topics" },
      { num: 3, title: "Study Availability" },
      { num: 4, title: "Confirmation" },
    ];

    container.innerHTML = `
      <div style="min-height:100vh;background:var(--bg);padding:34px 18px;display:flex;justify-content:center;align-items:flex-start;">
        <div class="card" style="max-width:780px;width:100%;padding:28px 30px;border-radius:24px;">
          <div class="between" style="margin-bottom:18px;">
            <div>
              <span class="pill pill-primary">First-Time Student Setup &bull; Step ${step} of 4</span>
              <h1 style="font-size:1.45rem;font-weight:800;margin-top:8px;">Welcome, ${escapeHtml(formState.name || "Student")}!</h1>
              <p class="card-subtitle">Complete these 4 quick steps to generate your personalized initial study timetable.</p>
            </div>
          </div>

          <div class="wizard-stepper">
            ${stepsMeta.map((s) => `
              <div class="wizard-step ${step === s.num ? "active" : step > s.num ? "done" : ""}">
                <div class="wizard-num"><span>${step > s.num ? "&#10003;" : s.num}</span></div>
                <span>${s.title}</span>
              </div>
            `).join("")}
          </div>

          <div id="wizard-body"></div>
        </div>
      </div>
    `;

    const bodyEl = container.querySelector("#wizard-body");
    if (step === 1) renderStep1(bodyEl);
    else if (step === 2) renderStep2(bodyEl);
    else if (step === 3) renderStep3(bodyEl);
    else renderStep4(bodyEl);
  }

  function renderStep1(bodyEl) {
    bodyEl.innerHTML = `
      <form id="wiz-step1" class="form-grid" style="gap:16px;">
        <div class="grid-2">
          <div class="field">
            <label>Full Name</label>
            <input class="input" name="name" value="${escapeHtml(formState.name)}" required />
          </div>
          <div class="field">
            <label>Academic Year</label>
            <input class="input" name="academic_year" value="${escapeHtml(formState.academic_year)}" placeholder="e.g. 2nd Year / Grade 12" required />
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>College / Institution</label>
            <input class="input" name="college" value="${escapeHtml(formState.college)}" placeholder="e.g. Northbridge Institute of Technology" required />
          </div>
          <div class="field">
            <label>Course / Program</label>
            <input class="input" name="course_program" value="${escapeHtml(formState.course_program)}" placeholder="e.g. B.S. Computer Science" required />
          </div>
        </div>
        <div class="field">
          <label>Avatar Style</label>
          <div class="row">
            ${AVATARS.map((a) => `
              <button type="button" class="radio-chip ${formState.avatar_url === a.id ? "selected" : ""}" data-av="${a.id}">${a.label}</button>
            `).join("")}
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:6px;">
          <button type="submit" class="btn btn-primary">Next: Subjects &amp; Topics &rarr;</button>
        </div>
      </form>
    `;

    bodyEl.querySelectorAll("[data-av]").forEach((b) => {
      b.addEventListener("click", () => {
        formState.avatar_url = b.dataset.av;
        draw();
      });
    });

    bodyEl.querySelector("#wiz-step1").addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      formState.name = String(fd.get("name") || "").trim();
      formState.academic_year = String(fd.get("academic_year") || "").trim();
      formState.college = String(fd.get("college") || "").trim();
      formState.course_program = String(fd.get("course_program") || "").trim();
      if (formState.name.length < 2) {
        toast("Please enter your full name.", "error");
        return;
      }
      step = 2;
      draw();
    });
  }

  function renderStep2(bodyEl) {
    bodyEl.innerHTML = `
      <div class="stack" style="gap:16px;">
        <div>
          <label style="font-size:0.84rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:8px;">Quick-Add Popular Subjects</label>
          <div class="row" style="gap:8px;">
            ${DEFAULT_SUBJECT_TEMPLATES.map((tpl) => {
              const exists = formState.subjects.some((s) => s.name.toLowerCase() === tpl.name.toLowerCase());
              return `<button type="button" class="radio-chip ${exists ? "selected" : ""}" data-tpl="${escapeHtml(tpl.name)}">${exists ? "&#10003; " : "+ "}${escapeHtml(tpl.name)}</button>`;
            }).join("")}
          </div>
        </div>

        <form id="add-custom-subj-form" class="row">
          <input class="input" id="wiz-new-subj" placeholder="Add custom subject (e.g. Economics)" style="flex:1;" required />
          <button type="submit" class="btn btn-secondary">${icon("plus", 15)} Add Subject</button>
        </form>

        <div class="stack" style="gap:12px;">
          ${formState.subjects.length ? formState.subjects.map((subj, idx) => `
            <div style="padding:14px;border-radius:14px;border:1px solid var(--border);background:var(--surface-subtle);">
              <div class="between" style="margin-bottom:8px;">
                <strong>${escapeHtml(subj.name)}</strong>
                <button type="button" class="btn btn-sm btn-danger-soft" data-rem-subj="${idx}">Remove Subject</button>
              </div>
              <div class="row" style="gap:6px;margin-bottom:10px;">
                ${subj.topics.map((t, tidx) => `
                  <span class="pill pill-primary">
                    ${escapeHtml(t)}
                    <button type="button" data-rem-topic="${idx}:${tidx}" style="font-weight:800;margin-left:4px;">&times;</button>
                  </span>
                `).join("")}
              </div>
              <div class="row">
                <input class="input" data-topic-input="${idx}" placeholder="Add topic under ${escapeHtml(subj.name)}" style="flex:1;padding:7px 11px;font-size:0.84rem;" />
                <button type="button" class="btn btn-sm btn-soft" data-add-topic="${idx}">+ Add Topic</button>
              </div>
            </div>
          `).join("") : `<div class="alert-banner error">Add at least one subject to continue.</div>`}
        </div>

        <div class="between" style="margin-top:6px;">
          <button type="button" id="wiz-back-1" class="btn btn-secondary">&larr; Back</button>
          <button type="button" id="wiz-next-3" class="btn btn-primary">Next: Study Availability &rarr;</button>
        </div>
      </div>
    `;

    bodyEl.querySelectorAll("[data-tpl]").forEach((b) => {
      b.addEventListener("click", () => {
        const name = b.dataset.tpl;
        const existingIdx = formState.subjects.findIndex((s) => s.name.toLowerCase() === name.toLowerCase());
        if (existingIdx >= 0) {
          formState.subjects.splice(existingIdx, 1);
        } else {
          const tpl = DEFAULT_SUBJECT_TEMPLATES.find((t) => t.name === name);
          formState.subjects.push({ name, topics: [...(tpl?.topics || ["Core Concepts"])], importance: "Medium" });
        }
        draw();
      });
    });

    bodyEl.querySelector("#add-custom-subj-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = bodyEl.querySelector("#wiz-new-subj").value.trim();
      if (!val) return;
      if (!formState.subjects.some((s) => s.name.toLowerCase() === val.toLowerCase())) {
        formState.subjects.push({ name: val, topics: ["Core Fundamentals", "Practice Problems"], importance: "Medium" });
      }
      draw();
    });

    bodyEl.querySelectorAll("[data-rem-subj]").forEach((b) => {
      b.addEventListener("click", () => {
        formState.subjects.splice(Number(b.dataset.remSubj), 1);
        draw();
      });
    });

    bodyEl.querySelectorAll("[data-rem-topic]").forEach((b) => {
      b.addEventListener("click", () => {
        const [si, ti] = b.dataset.remTopic.split(":").map(Number);
        formState.subjects[si].topics.splice(ti, 1);
        draw();
      });
    });

    bodyEl.querySelectorAll("[data-add-topic]").forEach((b) => {
      b.addEventListener("click", () => {
        const idx = Number(b.dataset.addTopic);
        const inp = bodyEl.querySelector(`[data-topic-input="${idx}"]`);
        const val = inp.value.trim();
        if (!val) return;
        formState.subjects[idx].topics.push(val);
        draw();
      });
    });

    bodyEl.querySelector("#wiz-back-1").addEventListener("click", () => {
      step = 1;
      draw();
    });
    bodyEl.querySelector("#wiz-next-3").addEventListener("click", () => {
      if (!formState.subjects.length) {
        toast("Please add at least one subject.", "error");
        return;
      }
      step = 3;
      draw();
    });
  }

  function renderStep3(bodyEl) {
    bodyEl.innerHTML = `
      <form id="wiz-step3" class="form-grid" style="gap:16px;">
        <div class="reminder-box">
          <div class="between">
            <div>
              <div style="font-weight:750;font-size:1rem;">How many hours can you study daily?</div>
              <div class="card-subtitle">Study Planner automatically distributes these hours across your subjects and topics.</div>
            </div>
            <span class="pill pill-primary" id="wiz-hours-badge" style="font-size:0.95rem;padding:6px 14px;">${formState.hours} hours/day</span>
          </div>
          <input id="wiz-hours-slider" type="range" min="1" max="10" step="0.5" value="${formState.hours}" style="width:100%;margin:14px 0 8px;accent-color:var(--primary);" />
          <div class="grid-2" style="margin-top:8px;">
            <div class="field">
              <label>Preferred Study Start Time (optional)</label>
              <input class="input" type="time" name="preferred_start_time" value="${escapeHtml(formState.preferred_start_time)}" />
            </div>
            <div class="field">
              <label>Preferred Study End Time (optional)</label>
              <input class="input" type="time" name="preferred_end_time" value="${escapeHtml(formState.preferred_end_time)}" />
            </div>
          </div>
        </div>

        ${renderStudyPrefCards(formState.study_technique, formState.study_control_mode)}

        <div class="between" style="margin-top:6px;">
          <button type="button" id="wiz-back-2" class="btn btn-secondary">&larr; Back</button>
          <button type="submit" class="btn btn-primary">Next: Review &amp; Confirm &rarr;</button>
        </div>
      </form>
    `;

    bodyEl.querySelectorAll("[data-pick-tech]").forEach((b) => {
      b.addEventListener("click", () => {
        formState.study_technique = b.dataset.pickTech;
        draw();
      });
    });
    bodyEl.querySelectorAll("[data-pick-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        formState.study_control_mode = b.dataset.pickMode;
        draw();
      });
    });

    const slider = bodyEl.querySelector("#wiz-hours-slider");
    const badge = bodyEl.querySelector("#wiz-hours-badge");
    slider.addEventListener("input", () => {
      formState.hours = parseFloat(slider.value);
      badge.textContent = `${formState.hours} hours/day`;
    });

    bodyEl.querySelector("#wiz-back-2").addEventListener("click", () => {
      step = 2;
      draw();
    });
    bodyEl.querySelector("#wiz-step3").addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      formState.preferred_start_time = String(fd.get("preferred_start_time") || "18:00");
      formState.preferred_end_time = String(fd.get("preferred_end_time") || "21:00");
      step = 4;
      draw();
    });
  }

  function renderStep4(bodyEl) {
    bodyEl.innerHTML = `
      <div class="stack" style="gap:16px;">
        <div style="padding:16px;border-radius:16px;background:var(--surface-subtle);border:1px solid var(--border);">
          <div style="font-weight:750;margin-bottom:8px;color:var(--primary);">1. Personal Details</div>
          <div class="grid-2" style="font-size:0.88rem;">
            <div><strong>Name:</strong> ${escapeHtml(formState.name)}</div>
            <div><strong>Academic Year:</strong> ${escapeHtml(formState.academic_year)}</div>
            <div><strong>College:</strong> ${escapeHtml(formState.college)}</div>
            <div><strong>Program:</strong> ${escapeHtml(formState.course_program)}</div>
          </div>
        </div>

        <div style="padding:16px;border-radius:16px;background:var(--surface-subtle);border:1px solid var(--border);">
          <div style="font-weight:750;margin-bottom:8px;color:var(--primary);">2. Subjects &amp; Topics (${formState.subjects.length})</div>
          <div class="stack" style="gap:8px;font-size:0.86rem;">
            ${formState.subjects.map((s) => `
              <div><strong>${escapeHtml(s.name)}:</strong> ${escapeHtml(s.topics.join(", "))}</div>
            `).join("")}
          </div>
        </div>

        <div style="padding:16px;border-radius:16px;background:var(--surface-subtle);border:1px solid var(--border);">
          <div style="font-weight:750;margin-bottom:8px;color:var(--primary);">3. Daily Study Availability &amp; Preferences</div>
          <div style="font-size:0.88rem;line-height:1.6;">
            <div><strong>Daily study budget:</strong> ${formState.hours} hours/day &bull; <strong>Preferred window:</strong> ${formatTime12(formState.preferred_start_time)} – ${formatTime12(formState.preferred_end_time)}</div>
            <div><strong>Study technique:</strong> ${escapeHtml((STUDY_TECHNIQUES.find((t) => t.id === formState.study_technique) || {}).label || formState.study_technique)} &bull; <strong>Control level:</strong> ${escapeHtml((STUDY_CONTROL_MODES.find((m) => m.id === formState.study_control_mode) || {}).label || formState.study_control_mode)}</div>
          </div>
        </div>

        <div class="between" style="margin-top:6px;">
          <button type="button" id="wiz-back-3" class="btn btn-secondary">&larr; Back</button>
          <button type="button" id="wiz-finish" class="btn btn-primary" style="padding:11px 22px;">
            ${icon("sparkles", 17)} Generate Initial Timetable &amp; Go to Dashboard
          </button>
        </div>
      </div>
    `;

    bodyEl.querySelector("#wiz-back-3").addEventListener("click", () => {
      step = 3;
      draw();
    });

    bodyEl.querySelector("#wiz-finish").addEventListener("click", async () => {
      try {
        const res = await api("/api/profile", {
          method: "PUT",
          body: {
            name: formState.name,
            academic_year: formState.academic_year,
            college: formState.college,
            course_program: formState.course_program,
            avatar_url: formState.avatar_url,
            daily_study_minutes: Math.round(formState.hours * 60),
            preferred_start_time: formState.preferred_start_time,
            preferred_end_time: formState.preferred_end_time,
            study_technique: formState.study_technique,
            study_control_mode: formState.study_control_mode,
            subjects: formState.subjects,
            onboarded: true,
            regenerate_timetable: true,
          },
        });
        toast("Initial study timetable generated! Welcome to your Dashboard.", "success");
        onComplete(res.student);
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  draw();
}
