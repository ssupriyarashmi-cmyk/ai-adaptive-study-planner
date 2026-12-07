/** Planner page: Daily-First default view, Weekly secondary tab, breaks, study techniques, & live session launcher. */
import { api, escapeHtml, formatMinutes, formatTime12, toast } from "../api.js";
import { icon } from "../icons.js";
import { openStudySessionModal } from "./study_session.js";

function addDaysIso(baseDate, offsetDays) {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export async function renderPlannerView(container) {
  let viewMode = "daily"; // ALWAYS Daily View by default on Planner open
  let selectedDayIndex = 0;
  let weekOffset = 0;

  async function loadAndDraw() {
    container.innerHTML = `<div class="card">Loading your daily study timetable...</div>`;
    try {
      const data = await api("/api/timetable");
      const { plan, sessions, assignments, exams, daily_study_minutes, study_technique, study_control_mode } = data;
      const isAdaptive = plan.plan_type === "adaptive";
      const diffs = plan.diff?.course_diffs || [];
      const topicDiffs = plan.diff?.topic_diffs || [];

      const today = new Date();
      today.setHours(12, 0, 0, 0);

      // Build 7-day structures from the same underlying timetable data (with weekOffset for Weekly View)
      const byDay = Array.from({ length: 7 }, (_, idx) => {
        const displayOffset = viewMode === "weekly" ? weekOffset * 7 + idx : idx;
        const dateStr = addDaysIso(today, displayOffset);
        const mappedDayIndex = ((displayOffset % 7) + 7) % 7;
        const daySessions = sessions.filter((s) =>
          displayOffset >= 0 && displayOffset < 7 ? s.day_index === idx : s.day_index === mappedDayIndex
        );
        const dayAssignments = assignments.filter((a) => (a.deadline || "").slice(0, 10) === dateStr);
        const dayExams = exams.filter((e) => (e.exam_date || "").slice(0, 10) === dateStr);
        const dObj = new Date(`${dateStr}T12:00:00`);
        const label = displayOffset === 0 ? "Today" : displayOffset === 1 ? "Tomorrow" : dObj.toLocaleDateString(undefined, { weekday: "short" });
        const fullDate = dObj.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", year: "numeric" });
        const shortDate = dObj.toLocaleDateString(undefined, { month: "short", day: "numeric" });
        return { idx, displayOffset, label, fullDate, shortDate, dateStr, sessions: daySessions, assignments: dayAssignments, exams: dayExams };
      });

      const activeDay = byDay[selectedDayIndex] || byDay[0];
      const studyOnly = activeDay.sessions.filter((s) => (s.session_type || "study") === "study");
      const breakOnly = activeDay.sessions.filter((s) => (s.session_type || "study") !== "study");
      const plannedStudyMins = studyOnly.reduce((acc, s) => acc + s.duration_minutes, 0);
      const completedStudyMins = studyOnly.filter((s) => s.is_completed).reduce((acc, s) => acc + s.duration_minutes, 0);
      const remainingStudyMins = Math.max(0, plannedStudyMins - completedStudyMins);
      const completedCount = studyOnly.filter((s) => s.is_completed).length;

      container.innerHTML = `
        <div class="stack" style="gap:18px;">
          <!-- Header & View Mode Controls -->
          <div class="card">
            <div class="between">
              <div class="row" style="gap:10px;">
                <span class="pill ${isAdaptive ? "pill-violet" : "pill-blue"}" style="font-size:0.84rem;padding:6px 13px;">
                  ${icon("sparkles", 14)} ${isAdaptive ? "Adaptive Plan" : "Initial Plan"}
                </span>
                ${isAdaptive ? `<span class="pill pill-success">Updated by AI</span>` : ""}
                <div>
                  <div style="font-weight:750;font-size:1.04rem;">
                    ${viewMode === "daily" ? escapeHtml(activeDay.fullDate) : "Weekly Study Overview"}
                  </div>
                  <div class="card-subtitle">
                    Mode: <strong>${escapeHtml((study_control_mode || "ai_assisted").replace(/_/g, " "))}</strong> &bull;
                    Preference: <strong>${escapeHtml((study_technique || "ai_recommended").replace(/_/g, " "))}</strong>
                  </div>
                </div>
              </div>

              <div class="row">
                <div class="tabs">
                  <button class="tab-btn ${viewMode === "daily" ? "active" : ""}" data-view="daily">Daily View</button>
                  <button class="tab-btn ${viewMode === "weekly" ? "active" : ""}" data-view="weekly">Weekly View</button>
                </div>
                <button class="btn btn-primary btn-sm" id="btn-readapt">${icon("sparkles", 14)} Re-Adapt</button>
              </div>
            </div>

            <!-- Legend -->
            <div class="row" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);gap:14px;font-size:0.78rem;">
              <span class="row" style="gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:var(--primary);display:inline-block;"></span> Study Session</span>
              <span class="row" style="gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:#10b981;display:inline-block;"></span> Short Break</span>
              <span class="row" style="gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:#8b5cf6;display:inline-block;"></span> Long Break</span>
              <span class="row" style="gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:var(--warning);display:inline-block;"></span> Assignment</span>
              <span class="row" style="gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:var(--danger);display:inline-block;"></span> Exam / Test</span>
            </div>
          </div>

          ${viewMode === "daily" ? `
            <!-- Daily Overview Stats -->
            <div class="grid-4">
              <div class="kpi-card">
                <div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary);">${icon("clock", 20)}</div>
                <div>
                  <div class="kpi-value">${formatMinutes(daily_study_minutes)}</div>
                  <div class="kpi-label">Available Study Time</div>
                </div>
              </div>
              <div class="kpi-card">
                <div class="kpi-icon" style="background:var(--blue-soft);color:var(--blue);">${icon("planner", 20)}</div>
                <div>
                  <div class="kpi-value">${formatMinutes(plannedStudyMins)}</div>
                  <div class="kpi-label">Planned Study (${breakOnly.length} breaks excl.)</div>
                </div>
              </div>
              <div class="kpi-card">
                <div class="kpi-icon" style="background:var(--success-soft);color:var(--success);">${icon("check", 20)}</div>
                <div>
                  <div class="kpi-value">${formatMinutes(completedStudyMins)}</div>
                  <div class="kpi-label">Completed (${completedCount}/${studyOnly.length} sessions)</div>
                </div>
              </div>
              <div class="kpi-card">
                <div class="kpi-icon" style="background:var(--violet-soft);color:var(--violet);">${icon("sparkles", 20)}</div>
                <div>
                  <div class="kpi-value">${formatMinutes(remainingStudyMins)}</div>
                  <div class="kpi-label">Remaining Study Time</div>
                </div>
              </div>
            </div>

            <!-- Daily Date Navigator & Timeline -->
            <div class="card">
              <div class="between" style="margin-bottom:16px;">
                <div class="row" style="gap:6px;">
                  <button type="button" class="icon-btn" id="day-prev" title="Previous Day">${icon("chevronLeft", 17)}</button>
                  ${byDay.map((d) => `
                    <button class="tab-btn ${selectedDayIndex === d.idx ? "active" : ""}" data-day-pick="${d.idx}" style="border:1px solid var(--border);">
                      ${escapeHtml(d.label)} <span style="opacity:0.7;font-size:0.74rem;">${escapeHtml(d.shortDate)}</span>
                    </button>
                  `).join("")}
                  <button type="button" class="icon-btn" id="day-next" title="Next Day">${icon("chevronRight", 17)}</button>
                </div>
              </div>

              <div class="stack" style="gap:10px;">
                ${activeDay.exams.map((ex) => `
                  <div class="mini-event" style="background:${ex.kind === "exam" ? "var(--danger-soft)" : "var(--blue-soft)"};color:${ex.kind === "exam" ? "var(--danger)" : "var(--blue)"};padding:10px 14px;">
                    ${ex.kind.toUpperCase()}: ${escapeHtml(ex.title)} (${escapeHtml(ex.course_name)}) &bull; ${escapeHtml(ex.importance)} Priority
                  </div>
                `).join("")}
                ${activeDay.assignments.map((a) => `
                  <div class="mini-event" style="background:var(--warning-soft);color:#b45309;padding:10px 14px;">
                    ASSIGNMENT DUE: ${escapeHtml(a.title)} (${escapeHtml(a.course_name)})
                  </div>
                `).join("")}

                ${activeDay.sessions.length ? activeDay.sessions.map((s, sIdx) => {
                  const stype = s.session_type || "study";
                  if (stype !== "study") {
                    const isLong = stype === "long_break";
                    return `
                      <div class="session-item" style="background:${isLong ? "#f5f3ff" : "#ecfdf5"};border-color:${isLong ? "#ddd6fe" : "#a7f3d0"};padding:10px 15px;">
                        <div class="row" style="gap:12px;flex:1;">
                          <span class="session-time" style="color:${isLong ? "var(--violet)" : "#059669"};">${formatTime12(s.start_time)} – ${formatTime12(s.end_time)}</span>
                          <span style="color:${isLong ? "var(--violet)" : "#059669"};">${icon("coffee", 18)}</span>
                          <div>
                            <div style="font-weight:700;font-size:0.9rem;color:${isLong ? "#5b21b6" : "#065f46"};">
                              ${isLong ? "Long Break" : "Short Break"} &mdash; ${s.duration_minutes} min
                            </div>
                            <div style="font-size:0.76rem;color:var(--text-secondary);">${escapeHtml(s.technique_reason || s.reason || "Rest & recharge")}</div>
                          </div>
                        </div>
                        <button type="button" class="btn btn-sm btn-secondary" data-start-sess="${sIdx}">${icon("play", 13)} Break Timer</button>
                      </div>
                    `;
                  }

                  const showAiRec =
                    study_control_mode === "ai_assisted" &&
                    s.recommended_technique &&
                    s.recommended_technique.toLowerCase() !== (s.study_technique || "").toLowerCase() &&
                    !s.is_completed;

                  return `
                    <div class="session-item ${s.is_completed ? "completed" : ""}" style="border-left:4px solid ${escapeHtml(s.course_color || "#6366F1")};">
                      <div class="row" style="gap:12px;flex:1;min-width:0;">
                        <span class="session-time">${formatTime12(s.start_time)} – ${formatTime12(s.end_time)}</span>
                        <div style="min-width:0;flex:1;">
                          <div class="row" style="gap:8px;">
                            <span style="font-weight:750;font-size:0.96rem;">${escapeHtml(s.course_name)} &mdash; <span style="color:var(--primary);">${escapeHtml(s.topic_name || "Core Study")}</span></span>
                            <span class="pill pill-violet" style="font-size:0.71rem;">${escapeHtml(s.study_technique || "Study")}</span>
                            ${s.clarity_feedback ? `<span class="pill ${s.clarity_feedback === "completely_understood" ? "pill-success" : s.clarity_feedback === "partially_understood" ? "pill-warning" : "pill-danger"}" style="font-size:0.7rem;">${escapeHtml(s.clarity_feedback.replace(/_/g, " "))}</span>` : ""}
                          </div>
                          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px;">${escapeHtml(s.reason || "")}</div>
                          ${showAiRec ? `
                            <div class="row" style="margin-top:5px;gap:6px;font-size:0.76rem;color:var(--primary);">
                              <span>AI recommends <strong>${escapeHtml(s.recommended_technique)}</strong></span>
                              <button type="button" class="btn btn-sm btn-soft" style="padding:2px 8px;font-size:0.72rem;" data-accept-tech="${s.id}">Apply</button>
                            </div>
                          ` : ""}
                        </div>
                      </div>
                      <div class="row" style="gap:8px;flex-shrink:0;">
                        <span class="pill pill-neutral">${s.duration_minutes} min</span>
                        ${s.is_completed ? `
                          <span class="pill pill-success">${icon("check", 13)} Completed</span>
                        ` : `
                          <button type="button" class="btn btn-sm btn-primary" data-start-sess="${sIdx}">${icon("play", 13)} Start Session</button>
                        `}
                      </div>
                    </div>
                  `;
                }).join("") : `<div style="color:var(--text-muted);padding:20px;">No study sessions for this day. Add subjects &amp; topics on Courses to populate your schedule.</div>`}
              </div>
            </div>
          ` : `
            <!-- Weekly View (Secondary) -->
            <div class="card">
              <div class="between" style="margin-bottom:14px;">
                <div class="card-title">${icon("planner", 18)} 7-Day Weekly Schedule</div>
                <div class="row" style="gap:8px;">
                  <button type="button" class="btn btn-sm btn-secondary" id="week-prev">${icon("chevronLeft", 14)} Prev Week</button>
                  <button type="button" class="btn btn-sm btn-soft" id="week-now">This Week</button>
                  <button type="button" class="btn btn-sm btn-secondary" id="week-next">Next Week ${icon("chevronRight", 14)}</button>
                </div>
              </div>
              <div class="week-grid">
                ${byDay.map((d) => {
                  const dStudyMins = d.sessions.filter((s) => (s.session_type || "study") === "study").reduce((a, b) => a + b.duration_minutes, 0);
                  return `
                    <div class="day-col ${d.displayOffset === 0 ? "today" : ""}">
                      <div class="day-col-header">
                        <div>
                          <div style="font-weight:750;font-size:0.88rem;">${escapeHtml(d.label)}</div>
                          <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(d.shortDate)}</div>
                        </div>
                        <span class="pill pill-neutral" style="font-size:0.68rem;">${formatMinutes(dStudyMins)}</span>
                      </div>

                      ${d.exams.map((ex) => `
                        <div class="mini-event" style="background:${ex.kind === "exam" ? "var(--danger-soft)" : "var(--blue-soft)"};color:${ex.kind === "exam" ? "#b91c1c" : "#1d4ed8"};">
                          ${ex.kind === "exam" ? "EXAM" : "TEST"}: ${escapeHtml(ex.title)}
                        </div>
                      `).join("")}

                      ${d.assignments.map((a) => `
                        <div class="mini-event" style="background:var(--warning-soft);color:#92400e;">
                          DUE: ${escapeHtml(a.title)}
                        </div>
                      `).join("")}

                      ${d.sessions.map((s) => {
                        const stype = s.session_type || "study";
                        if (stype !== "study") {
                          return `
                            <div style="padding:4px 8px;border-radius:8px;background:#ecfdf5;color:#065f46;font-size:0.7rem;font-weight:650;">
                              ${stype === "long_break" ? "Long Break" : "Break"} (${s.duration_minutes}m)
                            </div>
                          `;
                        }
                        return `
                          <div class="mini-session" style="border-left-color:${escapeHtml(s.course_color || "#6366F1")};opacity:${s.is_completed ? "0.6" : "1"};">
                            <div style="font-size:0.7rem;color:var(--primary);font-weight:700;">${formatTime12(s.start_time)} (${s.duration_minutes}m)</div>
                            <div style="font-weight:700;margin-top:2px;">${escapeHtml(s.course_name)}</div>
                            <div style="color:var(--text-secondary);font-size:0.74rem;">${escapeHtml(s.topic_name || "")}</div>
                            <div style="font-size:0.68rem;color:var(--violet);font-weight:650;margin-top:2px;">${escapeHtml(s.study_technique || "")}</div>
                          </div>
                        `;
                      }).join("")}
                    </div>
                  `;
                }).join("")}
              </div>
            </div>
          `}

          <!-- AI Adaptation Diff & Transparency Box -->
          <div class="card" style="background:linear-gradient(135deg,#fafaff,#f2f5ff);border-color:#d4daf8;">
            <div class="between" style="margin-bottom:8px;">
              <div class="card-title" style="color:var(--primary);">${icon("sparkles", 17)} Why did my timetable change?</div>
              ${isAdaptive ? `<span class="pill pill-violet">Updated by AI</span>` : `<span class="pill pill-blue">Initial Plan</span>`}
            </div>
            <p style="font-size:0.9rem;color:var(--text-secondary);margin-bottom:10px;">${escapeHtml(plan.summary_explanation)}</p>
            ${diffs.filter((d) => d.delta_min !== 0).length ? `
              <div class="row" style="gap:8px;">
                <span style="font-size:0.78rem;font-weight:700;color:var(--text-muted);">Subject changes today:</span>
                ${diffs.filter((d) => d.delta_min !== 0).map((d) => `
                  <span class="pill ${d.delta_min > 0 ? "pill-success" : "pill-neutral"}">
                    ${escapeHtml(d.name)}: ${d.delta_min > 0 ? "+" : ""}${d.delta_min} min
                  </span>
                `).join("")}
              </div>
            ` : ""}
            ${topicDiffs.filter((d) => d.delta_min !== 0).length ? `
              <div class="row" style="gap:8px;margin-top:8px;">
                <span style="font-size:0.78rem;font-weight:700;color:var(--text-muted);">Topic focus changes:</span>
                ${topicDiffs.filter((d) => d.delta_min !== 0).slice(0, 5).map((d) => `
                  <span class="pill ${d.delta_min > 0 ? "pill-violet" : "pill-neutral"}">
                    ${escapeHtml(d.name)}: ${d.delta_min > 0 ? "+" : ""}${d.delta_min} min
                  </span>
                `).join("")}
              </div>
            ` : ""}
          </div>
        </div>
      `;

      container.querySelectorAll("[data-view]").forEach((b) => {
        b.addEventListener("click", () => {
          viewMode = b.dataset.view;
          loadAndDraw();
        });
      });

      container.querySelectorAll("[data-day-pick]").forEach((b) => {
        b.addEventListener("click", () => {
          selectedDayIndex = Number(b.dataset.dayPick);
          loadAndDraw();
        });
      });

      container.querySelector("#day-prev")?.addEventListener("click", () => {
        selectedDayIndex = (selectedDayIndex + 6) % 7;
        loadAndDraw();
      });
      container.querySelector("#day-next")?.addEventListener("click", () => {
        selectedDayIndex = (selectedDayIndex + 1) % 7;
        loadAndDraw();
      });

      container.querySelector("#week-prev")?.addEventListener("click", () => {
        weekOffset -= 1;
        loadAndDraw();
      });
      container.querySelector("#week-now")?.addEventListener("click", () => {
        weekOffset = 0;
        loadAndDraw();
      });
      container.querySelector("#week-next")?.addEventListener("click", () => {
        weekOffset += 1;
        loadAndDraw();
      });

      container.querySelector("#btn-readapt")?.addEventListener("click", async () => {
        try {
          await api("/api/timetable/generate", { method: "POST", body: { reason: "Manual AI timetable recalculation" } });
          toast("Timetable recalculated with latest scores, clarity & break cadence!", "success");
          loadAndDraw();
        } catch (err) {
          toast(err.message, "error");
        }
      });

      container.querySelectorAll("[data-accept-tech]").forEach((b) => {
        b.addEventListener("click", async () => {
          try {
            const res = await api(`/api/sessions/${b.dataset.acceptTech}/accept-technique`, { method: "PUT", body: {} });
            toast(`Updated session technique to ${res.study_technique}`, "success");
            loadAndDraw();
          } catch (err) {
            toast(err.message, "error");
          }
        });
      });

      container.querySelectorAll("[data-start-sess]").forEach((b) => {
        b.addEventListener("click", () => {
          const idx = Number(b.dataset.startSess);
          const sess = activeDay.sessions[idx];
          const nextItem = activeDay.sessions[idx + 1];
          const nextBreak = nextItem && (nextItem.session_type || "study") !== "study" ? nextItem : null;
          openStudySessionModal(sess, nextBreak, loadAndDraw);
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card">Error loading timetable: ${escapeHtml(err.message)}</div>`;
    }
  }

  loadAndDraw();
}
