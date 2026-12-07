/** Student Profile and Settings views. */
import { api, AVATARS, escapeHtml, renderAvatar, renderStudyPrefCards, toast } from "../api.js";
import { icon } from "../icons.js";

export async function renderProfileView(container, ctx) {
  const { student } = ctx;
  let hours = Math.max(0.5, (student.daily_study_minutes || 180) / 60);
  let avatarUrl = student.avatar_url || "avatar-1";
  let studyTech = student.study_technique || "ai_recommended";
  let controlMode = student.study_control_mode || "ai_assisted";

  const coursesRes = await api("/api/courses").catch(() => ({ courses: [] }));
  const courses = coursesRes.courses || [];

  function draw() {
    container.innerHTML = `
      <div class="dash-split">
        <div class="card">
          <div class="card-header">
            <div class="row" style="gap:14px;">
              ${renderAvatar({ ...student, avatar_url: avatarUrl }, 54)}
              <div>
                <div class="card-title">${escapeHtml(student.name)}</div>
                <div class="card-subtitle">${escapeHtml(student.email)}</div>
              </div>
            </div>
          </div>

          <form id="profile-form" class="form-grid">
            <div class="grid-2">
              <div class="field">
                <label>Full Name</label>
                <input class="input" name="name" value="${escapeHtml(student.name)}" required />
              </div>
              <div class="field">
                <label>Academic Year</label>
                <input class="input" name="academic_year" value="${escapeHtml(student.academic_year || "")}" placeholder="e.g. 2nd Year" />
              </div>
            </div>

            <div class="grid-2">
              <div class="field">
                <label>Course / Program</label>
                <input class="input" name="course_program" value="${escapeHtml(student.course_program || "")}" placeholder="e.g. B.S. Applied Sciences" />
              </div>
              <div class="field">
                <label>College / Institution</label>
                <input class="input" name="college" value="${escapeHtml(student.college || "")}" placeholder="e.g. Northbridge Institute" />
              </div>
            </div>

            <div class="field">
              <label>Profile Picture (Preset or Upload)</label>
              <div class="row">
                ${AVATARS.map(
                  (a) => `<button type="button" class="radio-chip ${avatarUrl === a.id ? "selected" : ""}" data-av="${a.id}">${a.label}</button>`
                ).join("")}
                <label class="btn btn-sm btn-secondary" style="cursor:pointer;">
                  Upload Image <input type="file" id="avatar-upload" accept="image/*" style="display:none;" />
                </label>
              </div>
            </div>

            <div class="reminder-box">
              <div class="between">
                <div>
                  <div style="font-weight:750;">How much time can you study every day?</div>
                  <div class="card-subtitle">Updating this automatically redistributes your adaptive timetable.</div>
                </div>
                <span class="pill pill-primary" id="prof-hours-badge">${hours} hours/day</span>
              </div>
              <input id="prof-hours-slider" type="range" min="0.5" max="10" step="0.5" value="${hours}" style="width:100%;margin:12px 0 6px;accent-color:var(--primary);" />
              <div class="grid-2">
                <div class="field">
                  <label>Preferred Study Start</label>
                  <input class="input" type="time" name="preferred_start_time" value="${escapeHtml(student.preferred_start_time || "18:00")}" />
                </div>
                <div class="field">
                  <label>Preferred Study End</label>
                  <input class="input" type="time" name="preferred_end_time" value="${escapeHtml(student.preferred_end_time || "21:45")}" />
                </div>
              </div>
            </div>

            ${renderStudyPrefCards(studyTech, controlMode)}

            <button type="submit" class="btn btn-primary">Save Profile &amp; Update Timetable</button>
          </form>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${icon("courses", 18)} Enrolled Subjects (${courses.length})</div>
              <div class="card-subtitle">Manage topics from the Courses tab</div>
            </div>
            <button class="btn btn-sm btn-soft" id="prof-go-courses">Manage Courses</button>
          </div>
          <div class="stack" style="gap:10px;">
            ${courses.length ? courses.map((c) => `
              <div class="between" style="padding:11px 13px;border-radius:12px;border:1px solid var(--border);background:var(--surface-subtle);">
                <div class="row" style="gap:8px;">
                  <span style="width:10px;height:10px;border-radius:50%;background:${escapeHtml(c.color)};"></span>
                  <span style="font-weight:700;">${escapeHtml(c.name)}</span>
                </div>
                <span class="pill pill-neutral">${c.topics_count} topics</span>
              </div>
            `).join("") : `<div style="color:var(--text-muted);">No subjects added yet.</div>`}
          </div>
        </div>
      </div>
    `;

    const slider = container.querySelector("#prof-hours-slider");
    const badge = container.querySelector("#prof-hours-badge");
    slider?.addEventListener("input", () => {
      hours = parseFloat(slider.value);
      badge.textContent = `${hours} hours/day`;
    });

    container.querySelectorAll("[data-av]").forEach((b) => {
      b.addEventListener("click", () => {
        avatarUrl = b.dataset.av;
        draw();
      });
    });

    container.querySelectorAll("[data-pick-tech]").forEach((b) => {
      b.addEventListener("click", () => {
        studyTech = b.dataset.pickTech;
        draw();
      });
    });
    container.querySelectorAll("[data-pick-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        controlMode = b.dataset.pickMode;
        draw();
      });
    });

    container.querySelector("#avatar-upload")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        avatarUrl = String(reader.result || "avatar-1");
        draw();
      };
      reader.readAsDataURL(file);
    });

    container.querySelector("#prof-go-courses")?.addEventListener("click", () => ctx.navigate("courses"));

    container.querySelector("#profile-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await api("/api/profile", {
          method: "PUT",
          body: {
            name: fd.get("name"),
            academic_year: fd.get("academic_year"),
            course_program: fd.get("course_program"),
            college: fd.get("college"),
            avatar_url: avatarUrl,
            daily_study_minutes: Math.round(hours * 60),
            preferred_start_time: fd.get("preferred_start_time"),
            preferred_end_time: fd.get("preferred_end_time"),
            study_technique: studyTech,
            study_control_mode: controlMode,
            regenerate_timetable: true,
          },
        });
        ctx.setStudent(res.student);
        toast("Profile saved and study timetable updated!", "success");
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  draw();
}

export async function renderSettingsView(container, ctx) {
  const { student } = ctx;
  const prefs = student.notification_prefs || {
    assignments: true,
    exams: true,
    timetable: true,
    insights: true,
    browser: false,
  };
  const browserPerm = "Notification" in window ? Notification.permission : "unsupported";
  let setTech = student.study_technique || "ai_recommended";
  let setMode = student.study_control_mode || "ai_assisted";

  function drawSettings() {
    container.innerHTML = `
      <div class="stack" style="gap:18px;">
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${icon("sparkles", 18)} Study Technique &amp; AI Control Preferences</div>
              <div class="card-subtitle">Change how sessions are structured and how breaks are scheduled anytime</div>
            </div>
            <button type="button" id="btn-save-study-prefs" class="btn btn-primary btn-sm">Apply &amp; Update Timetable</button>
          </div>
          <div id="settings-study-prefs-wrap">${renderStudyPrefCards(setTech, setMode)}</div>
        </div>

      <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">${icon("bell", 18)} Notification &amp; Reminder Preferences</div>
            <div class="card-subtitle">Control in-app alerts, browser notifications, and default reminder lead times</div>
          </div>
        </div>
        <form id="settings-notif-form" class="form-grid">
          <label class="between" style="padding:10px 12px;border-radius:12px;border:1px solid var(--border);cursor:pointer;">
            <span><strong>Assignment Deadlines</strong><br/><small style="color:var(--text-muted);">Alert before assignment submission</small></span>
            <input type="checkbox" name="assignments" ${prefs.assignments !== false ? "checked" : ""} />
          </label>
          <label class="between" style="padding:10px 12px;border-radius:12px;border:1px solid var(--border);cursor:pointer;">
            <span><strong>Upcoming Exam Reminders</strong><br/><small style="color:var(--text-muted);">Alerts when exams are within 7 days</small></span>
            <input type="checkbox" name="exams" ${prefs.exams !== false ? "checked" : ""} />
          </label>
          <label class="between" style="padding:10px 12px;border-radius:12px;border:1px solid var(--border);cursor:pointer;">
            <span><strong>Timetable Adaptations</strong><br/><small style="color:var(--text-muted);">Notify when AI adjusts your schedule</small></span>
            <input type="checkbox" name="timetable" ${prefs.timetable !== false ? "checked" : ""} />
          </label>
          <label class="between" style="padding:10px 12px;border-radius:12px;border:1px solid var(--border);cursor:pointer;">
            <span><strong>AI Improvement Insights</strong><br/><small style="color:var(--text-muted);">Celebrate topic score gains</small></span>
            <input type="checkbox" name="insights" ${prefs.insights !== false ? "checked" : ""} />
          </label>

          <div class="field">
            <label>Default Assignment Reminder Timing</label>
            <select class="select" name="default_reminder_minutes">
              <option value="60" ${student.default_reminder_minutes === 60 ? "selected" : ""}>1 hour before</option>
              <option value="180" ${student.default_reminder_minutes === 180 ? "selected" : ""}>3 hours before</option>
              <option value="360" ${student.default_reminder_minutes === 360 ? "selected" : ""}>6 hours before</option>
              <option value="720" ${student.default_reminder_minutes === 720 ? "selected" : ""}>12 hours before</option>
              <option value="1440" ${!student.default_reminder_minutes || student.default_reminder_minutes === 1440 ? "selected" : ""}>24 hours before</option>
              <option value="2880" ${student.default_reminder_minutes === 2880 ? "selected" : ""}>2 days before</option>
            </select>
          </div>

          <div class="between" style="padding:12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);">
            <div>
              <div style="font-weight:700;font-size:0.88rem;">Browser Desktop Notifications</div>
              <div style="font-size:0.78rem;color:var(--text-muted);">Status: <strong>${escapeHtml(browserPerm)}</strong></div>
            </div>
            <button type="button" id="btn-enable-browser-notif" class="btn btn-sm btn-soft">
              ${browserPerm === "granted" ? "Send Test Alert" : "Enable Browser Alerts"}
            </button>
          </div>

          <button type="submit" class="btn btn-primary">Save Notification Settings</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">${icon("settings", 18)} Account &amp; Security</div>
            <div class="card-subtitle">Update your password or sign out of this device</div>
          </div>
        </div>
        <form id="settings-pw-form" class="form-grid">
          <div class="field">
            <label>Current Password</label>
            <input class="input" type="password" name="current_password" required />
          </div>
          <div class="field">
            <label>New Password</label>
            <input class="input" type="password" name="new_password" required />
          </div>
          <button type="submit" class="btn btn-secondary">Update Password</button>
        </form>
      </div>
    </div>
    </div>
  `;

    container.querySelectorAll("[data-pick-tech]").forEach((b) => {
      b.addEventListener("click", () => {
        setTech = b.dataset.pickTech;
        drawSettings();
      });
    });
    container.querySelectorAll("[data-pick-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        setMode = b.dataset.pickMode;
        drawSettings();
      });
    });
    container.querySelector("#btn-save-study-prefs")?.addEventListener("click", async () => {
      try {
        const res = await api("/api/profile", {
          method: "PUT",
          body: { study_technique: setTech, study_control_mode: setMode, regenerate_timetable: true },
        });
        ctx.setStudent(res.student);
        toast("Study preferences saved and timetable updated!", "success");
      } catch (err) {
        toast(err.message, "error");
      }
    });

  container.querySelector("#btn-enable-browser-notif")?.addEventListener("click", async () => {
    if (!("Notification" in window)) {
      toast("Browser notifications are not supported here; in-app alerts are active.", "info");
      return;
    }
    if (Notification.permission === "granted") {
      new Notification("Study Planner Reminder", { body: "Browser notifications are active and working!" });
      toast("Test notification sent!", "success");
      return;
    }
    const perm = await Notification.requestPermission();
    toast(perm === "granted" ? "Browser notifications enabled!" : "Permission declined; using in-app notifications.", perm === "granted" ? "success" : "info");
    renderSettingsView(container, ctx);
  });

  container.querySelector("#settings-notif-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const updatedPrefs = {
      assignments: fd.get("assignments") === "on",
      exams: fd.get("exams") === "on",
      timetable: fd.get("timetable") === "on",
      insights: fd.get("insights") === "on",
      browser: "Notification" in window && Notification.permission === "granted",
    };
    try {
      const res = await api("/api/profile", {
        method: "PUT",
        body: {
          notification_prefs: updatedPrefs,
          default_reminder_minutes: Number(fd.get("default_reminder_minutes")),
          regenerate_timetable: false,
        },
      });
      ctx.setStudent(res.student);
      toast("Settings saved!", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  });

  container.querySelector("#settings-pw-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api("/api/settings/password", {
        method: "PUT",
        body: {
          current_password: fd.get("current_password"),
          new_password: fd.get("new_password"),
        },
      });
      toast(res.message, "success");
      e.target.reset();
    } catch (err) {
      toast(err.message, "error");
    }
  });
  }

  drawSettings();
}
