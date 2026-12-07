/** Progress & Analytics page: KPIs, multi-quiz SVG line chart, topic groups, AI Study Insights. */
import { api, escapeHtml } from "../api.js";
import { renderTopicLineChart, scoreColor } from "../charts.js";
import { icon } from "../icons.js";

export async function renderProgressView(container, ctx) {
  container.innerHTML = `<div class="card">Loading progress analytics...</div>`;
  let selectedCourseFilter = "all";

  try {
    const res = await api("/api/progress");
    const { analysis } = res;
    const { overall, courses, topics, groups, insights } = analysis;

    function draw() {
      const testedTopics = topics.filter((t) => {
        if (!t.scores || !t.scores.length) return false;
        if (selectedCourseFilter === "all") return true;
        return String(t.course_id) === String(selectedCourseFilter);
      });

      // Prefer multi-attempt topics in chart for clear trend storytelling
      const chartTopics = testedTopics
        .slice()
        .sort((a, b) => b.scores.length - a.scores.length)
        .slice(0, 4);

      const chartSeries = chartTopics.map((t) => ({
        name: `${t.topic_name} (${t.course_name})`,
        points: t.history.map((h, i) => ({
          label: h.quiz_title || `Test ${i + 1}`,
          value: h.score_pct,
        })),
      }));

      container.innerHTML = `
        <div class="stack" style="gap:20px;">
          <div class="grid-4">
            <div class="kpi-card">
              <div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary);">${icon("progress", 22)}</div>
              <div>
                <div class="kpi-value">${overall.quizzes_completed ? `${overall.average_quiz_score}%` : "—"}</div>
                <div class="kpi-label">Average Quiz Score</div>
              </div>
            </div>
            <div class="kpi-card">
              <div class="kpi-icon" style="background:var(--blue-soft);color:var(--blue);">${icon("tests", 22)}</div>
              <div>
                <div class="kpi-value">${overall.quizzes_completed}</div>
                <div class="kpi-label">Quizzes Completed</div>
              </div>
            </div>
            <div class="kpi-card">
              <div class="kpi-icon" style="background:var(--success-soft);color:var(--success);">${icon("check", 22)}</div>
              <div>
                <div class="kpi-value">${overall.topics_mastered}</div>
                <div class="kpi-label">Topics Mastered</div>
              </div>
            </div>
            <div class="kpi-card">
              <div class="kpi-icon" style="background:var(--danger-soft);color:var(--danger);">${icon("alert", 22)}</div>
              <div>
                <div class="kpi-value">${overall.weak_topics_remaining}</div>
                <div class="kpi-label">Weak Topics Remaining</div>
              </div>
            </div>
          </div>

          <!-- Topic Progress Line Chart -->
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">${icon("trendUp", 18)} Topic Progress Over Multiple Quizzes</div>
                <div class="card-subtitle">Tracks whether weak topics are genuinely improving across successive tests</div>
              </div>
              <select class="select" id="prog-course-filter" style="max-width:220px;">
                <option value="all">All Subjects</option>
                ${courses.map((c) => `<option value="${c.id}" ${String(c.id) === String(selectedCourseFilter) ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
              </select>
            </div>
            ${renderTopicLineChart(chartSeries)}
          </div>

          <!-- Improving / Stable / Needs Attention -->
          <div class="grid-3">
            <div class="card">
              <div class="card-header">
                <div class="card-title" style="color:var(--blue);">Improving Topics (${groups.improving.length})</div>
              </div>
              <div class="stack" style="gap:9px;">
                ${groups.improving.length ? groups.improving.map((t) => renderTopicTile(t, "pill-blue")).join("") : `<div style="font-size:0.84rem;color:var(--text-muted);">Take multiple quizzes on a topic to track upward trends.</div>`}
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div class="card-title" style="color:#059669;">Stable &amp; Mastered (${groups.stable.length})</div>
              </div>
              <div class="stack" style="gap:9px;">
                ${groups.stable.length ? groups.stable.map((t) => renderTopicTile(t, "pill-success")).join("") : `<div style="font-size:0.84rem;color:var(--text-muted);">No stable topics recorded yet.</div>`}
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div class="card-title" style="color:#dc2626;">Needs Attention (${groups.needs_attention.length})</div>
              </div>
              <div class="stack" style="gap:9px;">
                ${groups.needs_attention.length ? groups.needs_attention.map((t) => renderTopicTile(t, "pill-danger")).join("") : `<div style="font-size:0.84rem;color:var(--text-muted);">Great work! No topics currently flagged weak.</div>`}
              </div>
            </div>
          </div>

          <!-- AI Study Insights -->
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">${icon("sparkles", 18)} AI Study Insights</div>
                <div class="card-subtitle">Plain-language explanation of how your quiz history shapes your study timetable</div>
              </div>
              <button class="btn btn-sm btn-primary" id="prog-go-quiz">Take Another Quiz</button>
            </div>
            <div class="stack" style="gap:10px;">
              ${insights.length ? insights.map((ins) => `
                <div style="padding:14px 16px;border-radius:14px;background:var(--surface-subtle);border:1px solid var(--border);">
                  <div class="between" style="margin-bottom:4px;">
                    <span style="font-weight:750;">${escapeHtml(ins.headline)}</span>
                    <span class="pill ${ins.severity === "warning" ? "pill-warning" : ins.severity === "improving" ? "pill-blue" : "pill-success"}">${escapeHtml(ins.course_name)}</span>
                  </div>
                  <p style="font-size:0.88rem;color:var(--text-secondary);">${escapeHtml(ins.recommendation)}</p>
                </div>
              `).join("") : `<div style="color:var(--text-muted);">Complete a mock quiz to unlock personalized AI insights.</div>`}
            </div>
          </div>
        </div>
      `;

      container.querySelector("#prog-course-filter")?.addEventListener("change", (e) => {
        selectedCourseFilter = e.target.value;
        draw();
      });
      container.querySelector("#prog-go-quiz")?.addEventListener("click", () => ctx.navigate("tests"));
    }

    draw();
  } catch (err) {
    container.innerHTML = `<div class="card">Error loading progress: ${escapeHtml(err.message)}</div>`;
  }
}

function renderTopicTile(t, pillCls) {
  const chain = t.scores.map((s) => `${Math.round(s)}%`).join(" → ");
  const col = scoreColor(t.latest_score);
  return `
    <div style="padding:11px 13px;border-radius:12px;border:1px solid var(--border);background:var(--surface-subtle);">
      <div class="between" style="margin-bottom:4px;">
        <span style="font-weight:700;font-size:0.88rem;">${escapeHtml(t.topic_name)}</span>
        <span style="font-weight:800;color:${col};">${t.latest_score !== null ? `${t.latest_score}%` : "—"}</span>
      </div>
      <div class="between" style="font-size:0.76rem;color:var(--text-muted);">
        <span>${escapeHtml(t.course_name)}</span>
        <span class="pill ${pillCls}" style="font-size:0.68rem;padding:2px 7px;">${escapeHtml(chain || t.trend)}</span>
      </div>
    </div>
  `;
}
