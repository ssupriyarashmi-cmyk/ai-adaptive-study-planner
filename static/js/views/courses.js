/** Courses & Topic-level management view. */
import { api, escapeHtml, toast } from "../api.js";
import { scoreColor } from "../charts.js";
import { icon } from "../icons.js";

const COURSE_COLORS = ["#6366F1", "#8B5CF6", "#3B82F6", "#10B981", "#0EA5E9", "#F59E0B", "#EC4899"];

export async function renderCoursesView(container, ctx) {
  container.innerHTML = `<div class="card">Loading courses and topics...</div>`;

  async function loadAndDraw() {
    try {
      const res = await api("/api/courses");
      const courses = res.courses || [];

      container.innerHTML = `
        <div class="stack" style="gap:20px;">
          <div class="card">
            <div class="between">
              <div>
                <div class="card-title">${icon("courses", 18)} Your Courses &amp; Topics</div>
                <div class="card-subtitle">Topic-level organization powers weak-topic detection and adaptive timetable scheduling.</div>
              </div>
              <button class="btn btn-primary" id="btn-open-add-course">${icon("plus", 16)} Add Subject</button>
            </div>
          </div>

          <div class="grid-2">
            ${courses.length ? courses.map((c) => {
              const avg = c.average_performance;
              const col = scoreColor(avg);
              return `
                <div class="card stack" style="gap:14px;">
                  <div class="between">
                    <div class="row" style="gap:10px;">
                      <span style="width:14px;height:14px;border-radius:5px;background:${escapeHtml(c.color)};display:inline-block;"></span>
                      <div>
                        <div style="font-size:1.08rem;font-weight:750;">${escapeHtml(c.name)}</div>
                        <div style="font-size:0.78rem;color:var(--text-muted);">Importance: ${escapeHtml(c.importance)} &bull; ${c.topics_count} topics</div>
                      </div>
                    </div>
                    <button class="btn btn-sm btn-danger-soft" data-del-course="${c.id}" title="Delete Subject">${icon("trash", 14)}</button>
                  </div>

                  <div class="grid-3" style="gap:10px;">
                    <div style="background:var(--surface-subtle);padding:10px 12px;border-radius:12px;">
                      <div style="font-size:0.74rem;color:var(--text-muted);">Avg Performance</div>
                      <div style="font-size:1.1rem;font-weight:780;color:${col};">${avg !== null ? `${avg}%` : "Untested"}</div>
                    </div>
                    <div style="background:var(--surface-subtle);padding:10px 12px;border-radius:12px;">
                      <div style="font-size:0.74rem;color:var(--text-muted);">Upcoming Tests</div>
                      <div style="font-size:1.1rem;font-weight:780;">${c.upcoming_tests}</div>
                    </div>
                    <div style="background:var(--surface-subtle);padding:10px 12px;border-radius:12px;">
                      <div style="font-size:0.74rem;color:var(--text-muted);">Weak Topics</div>
                      <div style="font-size:1.1rem;font-weight:780;color:${c.weak_topics_count ? "var(--danger)" : "var(--success)"};">${c.weak_topics_count}</div>
                    </div>
                  </div>

                  <div>
                    <div class="between" style="font-size:0.8rem;margin-bottom:5px;">
                      <span style="color:var(--text-secondary);font-weight:600;">Topic Mastery Progress</span>
                      <span style="font-weight:700;">${c.progress_pct}% (${c.mastered_count}/${c.topics_count} mastered)</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width:${c.progress_pct}%;background:${escapeHtml(c.color)};"></div>
                    </div>
                  </div>

                  <div style="border-top:1px solid var(--border);padding-top:12px;">
                    <div class="between" style="margin-bottom:8px;">
                      <span style="font-size:0.82rem;font-weight:700;color:var(--text-secondary);">Topics Breakdown</span>
                      <button class="btn btn-sm btn-soft" data-quiz-course="${c.id}">Quiz This Subject</button>
                    </div>
                    <div class="stack" style="gap:7px;">
                      ${c.topics.length ? c.topics.map((t) => {
                        const tCol = scoreColor(t.latest_score);
                        const trendCls = t.status === "Weak" ? "pill-danger" : t.trend === "Improving" ? "pill-blue" : t.status === "Strong" ? "pill-success" : "pill-neutral";
                        return `
                          <div class="between" style="padding:8px 10px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border);font-size:0.84rem;">
                            <div class="row" style="gap:8px;">
                              <span style="font-weight:620;">${escapeHtml(t.topic_name)}</span>
                              <span class="pill ${trendCls}" style="font-size:0.7rem;padding:2px 8px;">${escapeHtml(t.trend)}</span>
                            </div>
                            <div class="row" style="gap:8px;">
                              <span style="font-weight:700;color:${tCol};">${t.latest_score !== null ? `${t.latest_score}%` : "—"}</span>
                              <button class="btn btn-sm" style="padding:2px 6px;color:var(--text-muted);" data-del-topic="${t.topic_id}" title="Remove Topic">&times;</button>
                            </div>
                          </div>
                        `;
                      }).join("") : `<div style="font-size:0.82rem;color:var(--text-muted);">No topics added yet.</div>`}
                    </div>

                    <form class="row add-topic-form" data-course-id="${c.id}" style="margin-top:10px;">
                      <input class="input" name="topic_name" placeholder="Add topic (e.g. Chemical Bonding)" style="flex:1;padding:8px 11px;font-size:0.84rem;" required />
                      <button type="submit" class="btn btn-sm btn-secondary">${icon("plus", 14)} Add Topic</button>
                    </form>
                  </div>
                </div>
              `;
            }).join("") : `<div class="card" style="grid-column:1/-1;">No courses yet. Click <strong>Add Subject</strong> to begin!</div>`}
          </div>
        </div>
      `;

      container.querySelector("#btn-open-add-course")?.addEventListener("click", () => {
        openAddCourseModal(loadAndDraw);
      });

      container.querySelectorAll(".add-topic-form").forEach((form) => {
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const cid = form.dataset.courseId;
          const fd = new FormData(form);
          try {
            await api(`/api/courses/${cid}/topics`, {
              method: "POST",
              body: { name: fd.get("topic_name") },
            });
            toast("Topic added!", "success");
            loadAndDraw();
          } catch (err) {
            toast(err.message, "error");
          }
        });
      });

      container.querySelectorAll("[data-del-topic]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await api(`/api/topics/${btn.dataset.delTopic}`, { method: "DELETE" });
            toast("Topic removed.", "info");
            loadAndDraw();
          } catch (err) {
            toast(err.message, "error");
          }
        });
      });

      container.querySelectorAll("[data-del-course]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this subject and its topics?")) return;
          try {
            await api(`/api/courses/${btn.dataset.delCourse}`, { method: "DELETE" });
            toast("Subject deleted.", "info");
            loadAndDraw();
          } catch (err) {
            toast(err.message, "error");
          }
        });
      });

      container.querySelectorAll("[data-quiz-course]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ctx.navigate("tests", { preselectCourseId: Number(btn.dataset.quizCourse) });
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card">Error loading courses: ${escapeHtml(err.message)}</div>`;
    }
  }

  function openAddCourseModal(onCreated) {
    const modalRoot = document.getElementById("modal-root");
    let chosenColor = COURSE_COLORS[0];
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="course-modal-backdrop">
        <div class="modal-box">
          <div class="between" style="margin-bottom:14px;">
            <h3 style="font-size:1.15rem;font-weight:750;">Add New Subject</h3>
            <button id="close-course-modal" class="btn btn-sm btn-secondary">&times;</button>
          </div>
          <form id="add-course-form" class="form-grid">
            <div class="field">
              <label>Subject Name</label>
              <input class="input" name="name" placeholder="e.g. Organic Chemistry or Economics" required />
            </div>
            <div class="field">
              <label>Initial Topics (comma-separated)</label>
              <input class="input" name="topics" placeholder="e.g. Atomic Structure, Chemical Bonding, Thermodynamics" required />
            </div>
            <div class="grid-2">
              <div class="field">
                <label>Subject Importance</label>
                <select class="select" name="importance">
                  <option value="High">High</option>
                  <option value="Medium" selected>Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
              <div class="field">
                <label>Theme Color</label>
                <div class="row" style="padding-top:4px;">
                  ${COURSE_COLORS.map(
                    (c, idx) => `<button type="button" data-c="${c}" style="width:26px;height:26px;border-radius:8px;background:${c};border:${idx === 0 ? "3px solid #161b33" : "2px solid transparent"};"></button>`
                  ).join("")}
                </div>
              </div>
            </div>
            <div class="row" style="justify-content:flex-end;margin-top:6px;">
              <button type="button" id="cancel-course-modal" class="btn btn-secondary">Cancel</button>
              <button type="submit" class="btn btn-primary">Create Subject</button>
            </div>
          </form>
        </div>
      </div>
    `;
    const close = () => {
      modalRoot.innerHTML = "";
    };
    modalRoot.querySelector("#close-course-modal").addEventListener("click", close);
    modalRoot.querySelector("#cancel-course-modal").addEventListener("click", close);
    modalRoot.querySelectorAll("[data-c]").forEach((b) => {
      b.addEventListener("click", () => {
        chosenColor = b.dataset.c;
        modalRoot.querySelectorAll("[data-c]").forEach((x) => (x.style.border = "2px solid transparent"));
        b.style.border = "3px solid #161b33";
      });
    });
    modalRoot.querySelector("#add-course-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const topics = String(fd.get("topics") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      try {
        await api("/api/courses", {
          method: "POST",
          body: {
            name: fd.get("name"),
            importance: fd.get("importance"),
            color: chosenColor,
            topics,
          },
        });
        toast("Subject added and timetable updated!", "success");
        close();
        onCreated();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  loadAndDraw();
}
