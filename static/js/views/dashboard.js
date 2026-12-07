/** Dashboard home view: Today's Study Plan, Upcoming Events, Performance Summary, AI Insights. */
import { api, escapeHtml, formatMinutes, formatTime12, toast } from "../api.js";
import { scoreColor } from "../charts.js";
import { icon } from "../icons.js";
import { openStudySessionModal } from "./study_session.js";

export async function renderDashboardView(container, ctx) {
  container.innerHTML = `<div class="card">Loading your adaptive dashboard...</div>`;
  try {
    const data = await api("/api/dashboard");
    ctx.updateNotificationsCache(data.notifications, data.unread_count, data.newly_triggered);

    const { student, analysis, plan, today_sessions, upcoming_events } = data;
    const { overall, courses, insights } = analysis;
    const diffs = plan?.diff?.course_diffs || [];
    const isAdaptive = plan?.plan_type === "adaptive";
    const hr = new Date().getHours();
    const greeting = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    const profileMeta = [student.course_program, student.academic_year, student.college].filter(Boolean).join(" • ");

    container.innerHTML = `
      <div class="stack" style="gap:20px;">
        <div class="usp-banner">
          <div class="between">
            <div>
              <div class="row" style="gap:8px;margin-bottom:6px;">
                <span class="pill" style="background:rgba(255,255,255,0.2);color:#fff;">
                  ${icon("sparkles", 14)} ${isAdaptive ? "Adaptive Plan Active" : "Initial Baseline Plan"}
                </span>
                <span style="font-size:0.82rem;opacity:0.9;">Daily capacity: <strong>${formatMinutes(student.daily_study_minutes)}</strong></span>
              </div>
              <h2>${greeting}, ${escapeHtml(student.name)}!</h2>
              <p>${profileMeta ? `${escapeHtml(profileMeta)} — ` : ""}Study Planner learns where you need to improve and automatically adjusts your study plan.</p>
            </div>
            <div class="row">
              <button class="btn" id="dash-take-quiz" style="background:#fff;color:var(--primary);font-weight:700;">
                ${icon("tests", 16)} Take Mock Quiz
              </button>
              <button class="btn" id="dash-view-planner" style="background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.3);">
                ${icon("planner", 16)} Open Planner
              </button>
            </div>
          </div>
          <div class="loop-pills">
            <span class="loop-step">Plan</span><span class="loop-arrow">&rarr;</span>
            <span class="loop-step">Study</span><span class="loop-arrow">&rarr;</span>
            <span class="loop-step">Take Mock Test</span><span class="loop-arrow">&rarr;</span>
            <span class="loop-step">Analyze Performance</span><span class="loop-arrow">&rarr;</span>
            <span class="loop-step">Adapt Timetable</span><span class="loop-arrow">&rarr;</span>
            <span class="loop-step">Improve</span>
          </div>
        </div>

        <div class="grid-4">
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary);">${icon("clock", 22)}</div>
            <div>
              <div class="kpi-value">${formatMinutes(student.daily_study_minutes)}</div>
              <div class="kpi-label">Daily Study Budget</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--blue-soft);color:var(--blue);">${icon("progress", 22)}</div>
            <div>
              <div class="kpi-value">${overall.quizzes_completed ? `${overall.average_quiz_score}%` : "—"}</div>
              <div class="kpi-label">Avg Mock Quiz Score (${overall.quizzes_completed})</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--success-soft);color:var(--success);">${icon("check", 22)}</div>
            <div>
              <div class="kpi-value">${overall.topics_mastered} / ${overall.total_topics}</div>
              <div class="kpi-label">Topics Mastered</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:${overall.weak_topics_remaining ? "var(--danger-soft)" : "var(--success-soft)"};color:${overall.weak_topics_remaining ? "var(--danger)" : "var(--success)"};">${icon("alert", 22)}</div>
            <div>
              <div class="kpi-value">${overall.weak_topics_remaining}</div>
              <div class="kpi-label">Weak Topics Prioritized</div>
            </div>
          </div>
        </div>

        <div class="dash-split">
          <!-- Today's Study Plan -->
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">${icon("planner", 18)} Today's Study Plan</div>
                <div class="card-subtitle">${isAdaptive ? "Automatically prioritized by topic weakness, trend & exam proximity" : "Initial balanced baseline schedule"}</div>
              </div>
              <span class="pill ${isAdaptive ? "pill-violet" : "pill-blue"}">${isAdaptive ? "Adaptive Plan" : "Initial Plan"}</span>
            </div>
            <div class="stack" style="gap:10px;">
              ${today_sessions.length ? today_sessions.map((s, sIdx) => {
                const stype = s.session_type || "study";
                if (stype !== "study") {
                  const isLong = stype === "long_break";
                  return `
                    <div class="session-item" style="background:${isLong ? "#f5f3ff" : "#ecfdf5"};border-color:${isLong ? "#ddd6fe" : "#a7f3d0"};padding:9px 14px;">
                      <div class="row" style="gap:10px;flex:1;">
                        <span class="session-time" style="color:${isLong ? "var(--violet)" : "#059669"};">${formatTime12(s.start_time)} – ${formatTime12(s.end_time)}</span>
                        <span style="color:${isLong ? "var(--violet)" : "#059669"};">${icon("coffee", 16)}</span>
                        <span style="font-weight:700;font-size:0.86rem;color:${isLong ? "#5b21b6" : "#065f46"};">${isLong ? "Long Break" : "Short Break"} (${s.duration_minutes} min)</span>
                      </div>
                      <button type="button" class="btn btn-sm btn-secondary" data-dash-start="${sIdx}">Break Timer</button>
                    </div>
                  `;
                }
                return `
                  <div class="session-item ${s.is_completed ? "completed" : ""}" data-sess-id="${s.id}">
                    <div class="row" style="gap:12px;flex:1;min-width:0;">
                      <span class="session-time">${formatTime12(s.start_time)} – ${formatTime12(s.end_time)}</span>
                      <span class="session-dot" style="background:${escapeHtml(s.course_color || "#6366F1")};"></span>
                      <div style="min-width:0;">
                        <div class="row" style="gap:7px;">
                          <span style="font-weight:680;font-size:0.93rem;">${escapeHtml(s.course_name)} &mdash; <span style="color:var(--primary);">${escapeHtml(s.topic_name || "Core Study")}</span></span>
                          <span class="pill pill-violet" style="font-size:0.69rem;">${escapeHtml(s.study_technique || "Study")}</span>
                        </div>
                        <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(s.reason || "")}</div>
                      </div>
                    </div>
                    <div class="row" style="gap:8px;flex-shrink:0;">
                      <span class="pill pill-neutral">${s.duration_minutes} min</span>
                      ${s.is_completed ? `
                        <span class="pill pill-success">${icon("check", 12)} Done</span>
                      ` : `
                        <button type="button" class="btn btn-sm btn-primary" data-dash-start="${sIdx}">${icon("play", 13)} Start</button>
                      `}
                    </div>
                  </div>
                `;
              }).join("") : `<div style="color:var(--text-muted);padding:16px;">No sessions scheduled yet. Add courses &amp; topics to generate your study plan.</div>`}
            </div>
            ${plan?.summary_explanation ? `
              <div style="margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);font-size:0.84rem;">
                <strong>Why did my timetable change?</strong>
                <span style="color:var(--text-secondary);"> ${escapeHtml(plan.summary_explanation)}</span>
                ${diffs.filter((d) => d.delta_min !== 0).length ? `
                  <div class="row" style="margin-top:8px;gap:6px;">
                    ${diffs.filter((d) => d.delta_min !== 0).slice(0, 4).map((d) => `
                      <span class="pill ${d.delta_min > 0 ? "pill-violet" : "pill-neutral"}">
                        ${escapeHtml(d.name)}: ${d.delta_min > 0 ? "+" : ""}${d.delta_min} min
                      </span>
                    `).join("")}
                  </div>
                ` : ""}
              </div>
            ` : ""}
          </div>

          <!-- Upcoming Events -->
          <div class="stack">
            <div class="card">
              <div class="card-header">
                <div>
                  <div class="card-title">${icon("alert", 18)} Upcoming Events</div>
                  <div class="card-subtitle">Exams, tests &amp; assignment deadlines</div>
                </div>
                <button class="btn btn-sm btn-secondary" id="dash-add-asg">Assignments</button>
              </div>
              <div class="stack" style="gap:10px;">
                ${upcoming_events.length ? upcoming_events.slice(0, 5).map((ev) => {
                  const urgClass = ev.days_remaining <= 2 ? "pill-danger" : ev.days_remaining <= 6 ? "pill-warning" : "pill-blue";
                  const daysLabel = ev.days_remaining === 0 ? "Due Today" : ev.days_remaining === 1 ? "1 day left" : `${ev.days_remaining} days remaining`;
                  return `
                    <div class="between" style="padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--surface-subtle);">
                      <div>
                        <div style="font-weight:650;font-size:0.9rem;">${escapeHtml(ev.title)}</div>
                        <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(ev.course_name)} &bull; ${escapeHtml(ev.kind.toUpperCase())}</div>
                      </div>
                      <span class="pill ${urgClass}">${daysLabel}</span>
                    </div>
                  `;
                }).join("") : `<div style="color:var(--text-muted);font-size:0.88rem;">No upcoming exams or assignments yet.</div>`}
              </div>
            </div>

            <!-- Performance Summary -->
            <div class="card">
              <div class="card-header">
                <div class="card-title">${icon("progress", 18)} Performance Summary</div>
                <button class="btn btn-sm btn-soft" id="dash-view-progress">Details</button>
              </div>
              <div class="stack" style="gap:12px;">
                ${courses.length ? courses.map((c) => {
                  const pct = c.average_performance;
                  const col = scoreColor(pct);
                  return `
                    <div>
                      <div class="between" style="margin-bottom:5px;font-size:0.86rem;">
                        <span style="font-weight:650;">${escapeHtml(c.name)}</span>
                        <span style="font-weight:700;color:${col};">${pct !== null ? `${pct}%` : "No quiz yet"}</span>
                      </div>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${pct ?? 0}%;background:${col};"></div>
                      </div>
                    </div>
                  `;
                }).join("") : `<div style="color:var(--text-muted);font-size:0.88rem;">Add subjects to track performance.</div>`}
              </div>
            </div>
          </div>
        </div>

        <!-- AI Insights -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${icon("sparkles", 18)} AI Study Insights</div>
              <div class="card-subtitle">Topic-level analysis across your mock quizzes</div>
            </div>
          </div>
          <div class="grid-3">
            ${insights.length ? insights.slice(0, 3).map((ins) => {
              const badgeCls = ins.severity === "warning" ? "pill-warning" : ins.severity === "improving" ? "pill-blue" : "pill-success";
              const label = ins.severity === "warning" ? "Needs Attention" : ins.severity === "improving" ? "Improving Trend" : "Strong Area";
              return `
                <div style="padding:16px;border-radius:16px;border:1px solid var(--border);background:var(--surface-subtle);display:flex;flex-direction:column;gap:8px;">
                  <div class="between">
                    <span class="pill ${badgeCls}">${label}</span>
                    <span style="font-size:0.78rem;font-weight:700;color:var(--primary);">${escapeHtml(ins.scores_chain)}</span>
                  </div>
                  <div style="font-weight:700;font-size:0.95rem;">${escapeHtml(ins.headline)}</div>
                  <div style="font-size:0.84rem;color:var(--text-secondary);line-height:1.5;">${escapeHtml(ins.recommendation)}</div>
                </div>
              `;
            }).join("") : `
              <div style="grid-column:1/-1;color:var(--text-muted);font-size:0.9rem;">
                Take a mock quiz in <strong>Tests &amp; Quizzes</strong> so our AI can analyze your topic strengths and adapt your schedule.
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    container.querySelector("#dash-take-quiz")?.addEventListener("click", () => ctx.navigate("tests"));
    container.querySelector("#dash-view-planner")?.addEventListener("click", () => ctx.navigate("planner"));
    container.querySelector("#dash-add-asg")?.addEventListener("click", () => ctx.navigate("assignments"));
    container.querySelector("#dash-view-progress")?.addEventListener("click", () => ctx.navigate("progress"));

    container.querySelectorAll("[data-dash-start]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.dashStart);
        const sess = today_sessions[idx];
        const nextItem = today_sessions[idx + 1];
        const nextBreak = nextItem && (nextItem.session_type || "study") !== "study" ? nextItem : null;
        openStudySessionModal(sess, nextBreak, () => renderDashboardView(container, ctx));
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="card">Error loading dashboard: ${escapeHtml(err.message)}</div>`;
  }
}
