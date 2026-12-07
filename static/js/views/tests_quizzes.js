/** Tests & Quizzes page: Upcoming Exams/Tests, AI & Custom Mock Quizzes, Quiz Runner, Topic Result Analysis. */
import { api, escapeHtml, formatDateReadable, toast } from "../api.js";
import { scoreColor } from "../charts.js";
import { icon } from "../icons.js";

export async function renderTestsQuizzesView(container, ctx, params = {}) {
  let activeTab = params.preselectCourseId ? "quiz" : "quiz"; // 'exams' | 'quiz' | 'history'
  let quizMethod = "ai"; // 'ai' | 'custom'
  let activeQuiz = null; // { course, title, source, difficulty, questions }
  let quizAnswers = [];
  let quizResult = null;
  let preCourseId = params.preselectCourseId || null;

  async function loadAndDraw() {
    container.innerHTML = `<div class="card">Loading Tests &amp; Quizzes...</div>`;
    try {
      const [coursesRes, examsRes, quizzesRes] = await Promise.all([
        api("/api/courses"),
        api("/api/exams"),
        api("/api/quizzes"),
      ]);
      const courses = coursesRes.courses || [];
      const exams = examsRes.exams || [];
      const quizzes = quizzesRes.quizzes || [];

      if (!preCourseId && courses.length) preCourseId = courses[0].id;

      // If actively viewing quiz results
      if (quizResult) {
        drawQuizResults(container, quizResult, () => {
          quizResult = null;
          activeQuiz = null;
          loadAndDraw();
        }, ctx);
        return;
      }

      // If actively taking a mock quiz
      if (activeQuiz) {
        drawQuizRunner(container, activeQuiz, quizAnswers, async () => {
          try {
            const res = await api("/api/quizzes/submit", {
              method: "POST",
              body: {
                course_id: activeQuiz.course.id,
                title: activeQuiz.title,
                source: activeQuiz.source,
                difficulty: activeQuiz.difficulty,
                questions: activeQuiz.questions,
                answers: quizAnswers,
              },
            });
            quizResult = res;
            toast("Quiz evaluated! Your study timetable has been adapted.", "success");
            loadAndDraw();
          } catch (err) {
            toast(err.message, "error");
          }
        }, () => {
          activeQuiz = null;
          loadAndDraw();
        });
        return;
      }

      const selectedCourse = courses.find((c) => c.id === Number(preCourseId)) || courses[0];

      container.innerHTML = `
        <div class="stack" style="gap:18px;">
          <div class="card">
            <div class="between">
              <div>
                <div class="card-title">${icon("tests", 18)} Tests, Exams &amp; Adaptive Mock Quizzes</div>
                <div class="card-subtitle">Schedule upcoming exams and take topic-tagged mock quizzes to adapt your study timetable.</div>
              </div>
              <div class="tabs">
                <button class="tab-btn ${activeTab === "quiz" ? "active" : ""}" data-tab="quiz">Mock Quiz Lab</button>
                <button class="tab-btn ${activeTab === "exams" ? "active" : ""}" data-tab="exams">Upcoming Exams (${exams.length})</button>
                <button class="tab-btn ${activeTab === "history" ? "active" : ""}" data-tab="history">Quiz History (${quizzes.length})</button>
              </div>
            </div>
          </div>

          ${activeTab === "quiz" ? `
            <div class="card">
              <div class="between" style="margin-bottom:16px;">
                <div>
                  <h3 style="font-weight:750;font-size:1.08rem;">Create a Mock Quiz</h3>
                  <p class="card-subtitle">Both AI-generated and student-provided quizzes feed into topic-level weakness analysis.</p>
                </div>
                <div class="tabs">
                  <button class="tab-btn ${quizMethod === "ai" ? "active" : ""}" data-qmethod="ai">Option A: AI-Generated Quiz</button>
                  <button class="tab-btn ${quizMethod === "custom" ? "active" : ""}" data-qmethod="custom">Option B: Student-Provided Quiz</button>
                </div>
              </div>

              ${!courses.length ? `<div style="color:var(--text-muted);">Please add at least one course &amp; topics first on the Courses page.</div>` :
                quizMethod === "ai" ? `
                  <form id="ai-quiz-form" class="form-grid" style="max-width:740px;">
                    <div class="grid-3">
                      <div class="field">
                        <label>Subject</label>
                        <select class="select" name="course_id" id="ai-quiz-course">
                          ${courses.map((c) => `<option value="${c.id}" ${c.id === selectedCourse?.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
                        </select>
                      </div>
                      <div class="field">
                        <label>Difficulty</label>
                        <select class="select" name="difficulty">
                          <option value="Easy">Easy</option>
                          <option value="Medium" selected>Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                      </div>
                      <div class="field">
                        <label>Number of Questions</label>
                        <select class="select" name="num_questions">
                          <option value="5">5 Questions</option>
                          <option value="10" selected>10 Questions</option>
                          <option value="15">15 Questions</option>
                          <option value="20">20 Questions</option>
                        </select>
                      </div>
                    </div>

                    <div class="field">
                      <label>Select Topics to Test (leave all checked or focus on weak topics)</label>
                      <div class="row" id="ai-topic-pills" style="gap:8px;">
                        ${(selectedCourse?.topics || []).map((t) => `
                          <label class="radio-chip selected" style="gap:6px;">
                            <input type="checkbox" name="topic_ids" value="${t.topic_id}" checked style="accent-color:#fff;" />
                            ${escapeHtml(t.topic_name)}
                          </label>
                        `).join("")}
                      </div>
                    </div>

                    <div>
                      <button type="submit" class="btn btn-primary">${icon("sparkles", 16)} Generate &amp; Start Mock Quiz</button>
                    </div>
                  </form>
                ` : `
                  <form id="custom-quiz-form" class="form-grid" style="max-width:820px;">
                    <div class="grid-2">
                      <div class="field">
                        <label>Subject</label>
                        <select class="select" name="course_id" id="custom-quiz-course">
                          ${courses.map((c) => `<option value="${c.id}" ${c.id === selectedCourse?.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
                        </select>
                      </div>
                      <div class="field">
                        <label>Quiz Title</label>
                        <input class="input" name="title" placeholder="e.g. Chapter 3 Self-Test" value="Custom Topic Practice Test" required />
                      </div>
                    </div>
                    <div class="field">
                      <div class="between">
                        <label>Paste Your Questions (Topic tag links answers to your timetable!)</label>
                        <button type="button" id="btn-fill-sample" class="btn btn-sm btn-soft">Insert Sample Format</button>
                      </div>
                      <textarea class="textarea" name="raw_text" id="custom-raw-text" rows="6" placeholder="Q: What is the hybridization of SF6? | A: sp3 | B: sp3d | C: sp3d2 | D: sp2 | Ans: C | Topic: Chemical Bonding" required></textarea>
                      <span style="font-size:0.76rem;color:var(--text-muted);">Format per line: <code>Q: question | A: opt1 | B: opt2 | C: opt3 | D: opt4 | Ans: B | Topic: TopicName</code></span>
                    </div>
                    <div>
                      <button type="submit" class="btn btn-primary">${icon("tests", 16)} Load &amp; Take Custom Quiz</button>
                    </div>
                  </form>
                `
              }
            </div>
          ` : activeTab === "exams" ? `
            <div class="dash-split">
              <div class="card">
                <div class="card-header">
                  <div>
                    <div class="card-title">${icon("plus", 18)} Add Upcoming Test / Exam</div>
                    <div class="card-subtitle">Closer and higher-importance exams automatically raise topic priority.</div>
                  </div>
                </div>
                <form id="exam-form" class="form-grid">
                  <div class="field">
                    <label>Test / Exam Name</label>
                    <input class="input" name="title" placeholder="e.g. Chemistry Internal Assessment" required />
                  </div>
                  <div class="grid-2">
                    <div class="field">
                      <label>Subject</label>
                      <select class="select" name="course_id" id="exam-course-sel">
                        ${courses.map((c) => `<option value="${c.id}" ${c.id === selectedCourse?.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
                      </select>
                    </div>
                    <div class="field">
                      <label>Type</label>
                      <select class="select" name="kind">
                        <option value="exam">Exam</option>
                        <option value="test">Test</option>
                      </select>
                    </div>
                  </div>
                  <div class="grid-2">
                    <div class="field">
                      <label>Exam / Test Date</label>
                      <input class="input" type="date" name="exam_date" value="${new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10)}" required />
                    </div>
                    <div class="field">
                      <label>Importance / Priority</label>
                      <select class="select" name="importance">
                        <option value="Critical">Critical</option>
                        <option value="High" selected>High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </div>
                  </div>
                  <div class="field">
                    <label>Topics Included</label>
                    <div class="row" id="exam-topic-pills" style="gap:8px;">
                      ${(selectedCourse?.topics || []).map((t) => `
                        <label class="radio-chip selected">
                          <input type="checkbox" name="topic_ids" value="${t.topic_id}" checked />
                          ${escapeHtml(t.topic_name)}
                        </label>
                      `).join("")}
                    </div>
                  </div>
                  <button type="submit" class="btn btn-primary" ${courses.length ? "" : "disabled"}>Add Exam &amp; Update Timetable</button>
                </form>
              </div>

              <div class="card">
                <div class="card-header">
                  <div class="card-title">${icon("planner", 18)} Scheduled Tests &amp; Exams</div>
                </div>
                <div class="stack" style="gap:10px;">
                  ${exams.length ? exams.map((ex) => {
                    const dLeft = ex.days_remaining;
                    const badgeCls = dLeft !== null && dLeft <= 3 ? "pill-danger" : dLeft !== null && dLeft <= 7 ? "pill-warning" : "pill-blue";
                    return `
                      <div style="padding:14px;border-radius:14px;border:1px solid var(--border);background:var(--surface-subtle);">
                        <div class="between" style="margin-bottom:6px;">
                          <div class="row" style="gap:8px;">
                            <span class="pill ${ex.kind === "exam" ? "pill-violet" : "pill-blue"}">${ex.kind.toUpperCase()}</span>
                            <span style="font-weight:750;">${escapeHtml(ex.title)}</span>
                          </div>
                          <span class="pill ${badgeCls}">${dLeft === 0 ? "Today" : dLeft > 0 ? `${dLeft} days left` : "Past"}</span>
                        </div>
                        <div style="font-size:0.82rem;color:var(--text-secondary);">
                          <strong>${escapeHtml(ex.course_name)}</strong> &bull; ${formatDateReadable(ex.exam_date)} &bull; Importance: <strong>${escapeHtml(ex.importance)}</strong>
                        </div>
                        ${ex.topic_names?.length ? `
                          <div class="row" style="margin-top:8px;gap:6px;">
                            ${ex.topic_names.map((tn) => `<span class="pill pill-neutral" style="font-size:0.72rem;">${escapeHtml(tn)}</span>`).join("")}
                          </div>
                        ` : ""}
                        <div style="text-align:right;margin-top:8px;">
                          <button class="btn btn-sm btn-danger-soft" data-del-exam="${ex.id}">Remove</button>
                        </div>
                      </div>
                    `;
                  }).join("") : `<div style="color:var(--text-muted);">No tests or exams added yet.</div>`}
                </div>
              </div>
            </div>
          ` : `
            <div class="card">
              <div class="card-header">
                <div class="card-title">${icon("progress", 18)} Completed Quizzes &amp; Mock Tests</div>
              </div>
              <div class="stack" style="gap:10px;">
                ${quizzes.length ? quizzes.map((q) => {
                  const col = scoreColor(q.percentage);
                  return `
                    <div class="between" style="padding:13px 15px;border-radius:14px;border:1px solid var(--border);background:var(--surface-subtle);">
                      <div>
                        <div style="font-weight:720;">${escapeHtml(q.title)}</div>
                        <div style="font-size:0.8rem;color:var(--text-muted);">
                          ${escapeHtml(q.course_name)} &bull; ${q.source === "ai" ? "AI-Generated" : "Student-Provided"} &bull; ${escapeHtml(q.difficulty)} &bull; ${formatDateReadable(q.completed_at)}
                        </div>
                      </div>
                      <div class="row">
                        <span style="font-weight:800;font-size:1.05rem;color:${col};">${q.score}/${q.total_questions} (${q.percentage}%)</span>
                        <button class="btn btn-sm btn-secondary" data-view-quiz="${q.id}">Review</button>
                      </div>
                    </div>
                  `;
                }).join("") : `<div style="color:var(--text-muted);">No quizzes completed yet.</div>`}
              </div>
            </div>
          `}
        </div>
      `;

      container.querySelectorAll("[data-tab]").forEach((b) => {
        b.addEventListener("click", () => {
          activeTab = b.dataset.tab;
          loadAndDraw();
        });
      });

      container.querySelectorAll("[data-qmethod]").forEach((b) => {
        b.addEventListener("click", () => {
          quizMethod = b.dataset.qmethod;
          loadAndDraw();
        });
      });

      container.querySelector("#ai-quiz-course")?.addEventListener("change", (e) => {
        preCourseId = Number(e.target.value);
        loadAndDraw();
      });
      container.querySelector("#custom-quiz-course")?.addEventListener("change", (e) => {
        preCourseId = Number(e.target.value);
      });
      container.querySelector("#exam-course-sel")?.addEventListener("change", (e) => {
        preCourseId = Number(e.target.value);
        loadAndDraw();
      });

      // Toggle radio-chip visual state for checkboxes
      container.querySelectorAll("label.radio-chip input[type='checkbox']").forEach((cb) => {
        cb.addEventListener("change", () => {
          cb.closest("label").classList.toggle("selected", cb.checked);
        });
      });

      container.querySelector("#btn-fill-sample")?.addEventListener("click", () => {
        const c = courses.find((x) => x.id === Number(container.querySelector("#custom-quiz-course").value)) || courses[0];
        const t1 = c?.topics?.[0]?.topic_name || "Core Concepts";
        const t2 = c?.topics?.[1]?.topic_name || t1;
        container.querySelector("#custom-raw-text").value = [
          `Q: Which principle explains ${t1} most directly? | A: Conservation of Mass | B: Core ${t1} Law | C: Ideal Gas Rule | D: None | Ans: B | Topic: ${t1}`,
          `Q: When solving ${t2} problems, which factor is critical? | A: Boundary conditions | B: Random guessing | C: Ignoring signs | D: Skipping units | Ans: A | Topic: ${t2}`,
          `Q: What happens when system energy decreases in ${t2}? | A: Becomes unstable | B: Moves toward equilibrium | C: Stops all motion | D: Reverses mass | Ans: B | Topic: ${t2}`,
        ].join("\n");
      });

      container.querySelector("#ai-quiz-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const topic_ids = fd.getAll("topic_ids").map(Number);
        try {
          const res = await api("/api/quizzes/generate", {
            method: "POST",
            body: {
              course_id: Number(fd.get("course_id")),
              topic_ids,
              difficulty: fd.get("difficulty"),
              num_questions: Number(fd.get("num_questions")),
            },
          });
          activeQuiz = res;
          quizAnswers = new Array(res.questions.length).fill(null);
          loadAndDraw();
        } catch (err) {
          toast(err.message, "error");
        }
      });

      container.querySelector("#custom-quiz-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await api("/api/quizzes/parse-custom", {
            method: "POST",
            body: {
              course_id: Number(fd.get("course_id")),
              title: fd.get("title"),
              raw_text: fd.get("raw_text"),
            },
          });
          activeQuiz = res;
          quizAnswers = new Array(res.questions.length).fill(null);
          loadAndDraw();
        } catch (err) {
          toast(err.message, "error");
        }
      });

      container.querySelector("#exam-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api("/api/exams", {
            method: "POST",
            body: {
              title: fd.get("title"),
              course_id: Number(fd.get("course_id")),
              kind: fd.get("kind"),
              exam_date: fd.get("exam_date"),
              importance: fd.get("importance"),
              topic_ids: fd.getAll("topic_ids").map(Number),
            },
          });
          toast("Exam added & timetable priorities updated!", "success");
          loadAndDraw();
        } catch (err) {
          toast(err.message, "error");
        }
      });

      container.querySelectorAll("[data-del-exam]").forEach((b) => {
        b.addEventListener("click", async () => {
          await api(`/api/exams/${b.dataset.delExam}`, { method: "DELETE" });
          toast("Exam removed.", "info");
          loadAndDraw();
        });
      });

      container.querySelectorAll("[data-view-quiz]").forEach((b) => {
        b.addEventListener("click", async () => {
          const detail = await api(`/api/quizzes/${b.dataset.viewQuiz}`);
          const tBreakdown = (detail.topic_scores || []).map((ts) => ({
            topic_id: ts.topic_id,
            topic_name: ts.topic_name,
            correct: ts.correct_count,
            total: ts.total_count,
            percentage: ts.score_pct,
          }));
          quizResult = {
            title: detail.quiz.title,
            course_name: detail.quiz.course_name,
            score: detail.quiz.score,
            total_questions: detail.quiz.total_questions,
            percentage: detail.quiz.percentage,
            topic_breakdown: tBreakdown,
            strong_areas: tBreakdown.filter((t) => t.percentage >= 75),
            weak_areas: tBreakdown.filter((t) => t.percentage < 65),
            questions: detail.questions,
            timetable_update: null,
          };
          loadAndDraw();
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card">Error: ${escapeHtml(err.message)}</div>`;
    }
  }

  loadAndDraw();
}

function drawQuizRunner(container, quiz, answers, onSubmit, onCancel) {
  let currentIdx = 0;

  function renderQuestion() {
    const q = quiz.questions[currentIdx];
    const answeredCount = answers.filter((a) => a !== null).length;
    const pct = Math.round((answeredCount / quiz.questions.length) * 100);

    container.innerHTML = `
      <div class="stack" style="max-width:820px;margin:0 auto;">
        <div class="card">
          <div class="between" style="margin-bottom:10px;">
            <div>
              <span class="pill pill-primary">${escapeHtml(quiz.course.name)} &bull; ${escapeHtml(q.topic_name)}</span>
              <h2 style="font-size:1.15rem;font-weight:750;margin-top:6px;">${escapeHtml(quiz.title)}</h2>
            </div>
            <button class="btn btn-sm btn-secondary" id="quiz-cancel">Exit Quiz</button>
          </div>
          <div class="between" style="font-size:0.82rem;color:var(--text-muted);margin-bottom:6px;">
            <span>Question ${currentIdx + 1} of ${quiz.questions.length}</span>
            <span>${answeredCount} answered (${pct}%)</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:var(--primary);"></div></div>
        </div>

        <div class="card stack" style="gap:16px;">
          <div style="font-size:1.08rem;font-weight:700;line-height:1.45;">${escapeHtml(q.question_text)}</div>
          <div class="stack" style="gap:10px;">
            ${q.options.map((opt, idx) => `
              <button type="button" class="quiz-option ${answers[currentIdx] === idx ? "selected" : ""}" data-opt="${idx}">
                <span style="width:26px;height:26px;border-radius:8px;background:var(--bg-accent);display:grid;place-items:center;font-weight:700;font-size:0.82rem;flex-shrink:0;">
                  ${String.fromCharCode(65 + idx)}
                </span>
                <span>${escapeHtml(opt)}</span>
              </button>
            `).join("")}
          </div>

          <div class="between" style="padding-top:10px;border-top:1px solid var(--border);">
            <button type="button" class="btn btn-secondary" id="q-prev" ${currentIdx === 0 ? "disabled" : ""}>Previous</button>
            <div class="row" style="gap:6px;">
              ${quiz.questions.map((_, i) => `
                <button type="button" data-jump="${i}" style="width:28px;height:28px;border-radius:8px;font-size:0.76rem;font-weight:700;border:1px solid var(--border);background:${i === currentIdx ? "var(--primary)" : answers[i] !== null ? "var(--primary-soft)" : "#fff"};color:${i === currentIdx ? "#fff" : "var(--text)"};">${i + 1}</button>
              `).join("")}
            </div>
            ${currentIdx < quiz.questions.length - 1 ? `
              <button type="button" class="btn btn-primary" id="q-next">Next Question</button>
            ` : `
              <button type="button" class="btn btn-primary" id="q-submit">${icon("check", 16)} Submit &amp; Analyze</button>
            `}
          </div>
        </div>
      </div>
    `;

    container.querySelector("#quiz-cancel").addEventListener("click", onCancel);
    container.querySelectorAll("[data-opt]").forEach((b) => {
      b.addEventListener("click", () => {
        answers[currentIdx] = Number(b.dataset.opt);
        renderQuestion();
      });
    });
    container.querySelector("#q-prev")?.addEventListener("click", () => {
      if (currentIdx > 0) {
        currentIdx--;
        renderQuestion();
      }
    });
    container.querySelector("#q-next")?.addEventListener("click", () => {
      if (currentIdx < quiz.questions.length - 1) {
        currentIdx++;
        renderQuestion();
      }
    });
    container.querySelectorAll("[data-jump]").forEach((b) => {
      b.addEventListener("click", () => {
        currentIdx = Number(b.dataset.jump);
        renderQuestion();
      });
    });
    container.querySelector("#q-submit")?.addEventListener("click", onSubmit);
  }

  renderQuestion();
}

function drawQuizResults(container, res, onDone, ctx) {
  const diffs = res.timetable_update?.diff?.course_diffs || [];
  container.innerHTML = `
    <div class="stack" style="max-width:920px;margin:0 auto;gap:18px;">
      <div class="usp-banner">
        <div class="between">
          <div>
            <span class="pill" style="background:rgba(255,255,255,0.2);color:#fff;">Quiz Completed!</span>
            <h2 style="margin-top:8px;">${escapeHtml(res.title)} &mdash; ${res.score} / ${res.total_questions} (${res.percentage}%)</h2>
            <p>${res.timetable_update ? escapeHtml(res.timetable_update.summary_explanation) : "Topic-level performance breakdown"}</p>
          </div>
          <div class="row">
            <button class="btn" id="res-go-planner" style="background:#fff;color:var(--primary);font-weight:750;">View Adapted Timetable &rarr;</button>
            <button class="btn" id="res-back" style="background:rgba(255,255,255,0.18);color:#fff;">Back to Quizzes</button>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title" style="margin-bottom:14px;">Topic-Level Performance</div>
          <div class="stack" style="gap:12px;">
            ${(res.topic_breakdown || []).map((tb) => {
              const col = scoreColor(tb.percentage);
              return `
                <div>
                  <div class="between" style="font-size:0.88rem;margin-bottom:4px;">
                    <span style="font-weight:680;">${escapeHtml(tb.topic_name)}</span>
                    <span style="font-weight:750;color:${col};">${tb.percentage}% (${tb.correct}/${tb.total})</span>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${tb.percentage}%;background:${col};"></div></div>
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <div class="card stack" style="gap:14px;">
          <div>
            <div style="font-weight:750;color:#059669;margin-bottom:6px;">Strong Areas (&ge; 75%)</div>
            <div class="row" style="gap:6px;">
              ${res.strong_areas?.length ? res.strong_areas.map((a) => `<span class="pill pill-success">${escapeHtml(a.topic_name)} (${a.percentage}%)</span>`).join("") : `<span style="font-size:0.84rem;color:var(--text-muted);">None in this quiz yet.</span>`}
            </div>
          </div>
          <div>
            <div style="font-weight:750;color:#dc2626;margin-bottom:6px;">Weak Areas (&lt; 65% &mdash; Prioritized in Timetable)</div>
            <div class="row" style="gap:6px;">
              ${res.weak_areas?.length ? res.weak_areas.map((a) => `<span class="pill pill-danger">${escapeHtml(a.topic_name)} (${a.percentage}%)</span>`).join("") : `<span style="font-size:0.84rem;color:var(--text-muted);">No weak areas detected in this quiz!</span>`}
            </div>
          </div>
          ${diffs.filter((d) => d.delta_min !== 0).length ? `
            <div style="padding:12px;border-radius:12px;background:var(--primary-soft);">
              <div style="font-weight:750;font-size:0.86rem;color:var(--primary);margin-bottom:6px;">Automatic Timetable Adjustment</div>
              <div class="row" style="gap:6px;">
                ${diffs.filter((d) => d.delta_min !== 0).map((d) => `
                  <span class="pill ${d.delta_min > 0 ? "pill-violet" : "pill-neutral"}">
                    ${escapeHtml(d.name)}: ${d.delta_min > 0 ? "+" : ""}${d.delta_min} min
                  </span>
                `).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:12px;">Question-by-Question Review</div>
        <div class="stack" style="gap:10px;">
          ${(res.questions || []).map((q, idx) => `
            <div style="padding:12px 14px;border-radius:12px;border:1px solid ${q.is_correct ? "#a7f3d0" : "#fecaca"};background:${q.is_correct ? "#f0fdf4" : "#fef2f2"};">
              <div class="between" style="margin-bottom:4px;">
                <span style="font-weight:700;font-size:0.88rem;">Q${idx + 1}. ${escapeHtml(q.question_text)}</span>
                <span class="pill ${q.is_correct ? "pill-success" : "pill-danger"}">${q.is_correct ? "Correct" : "Incorrect"} &bull; ${escapeHtml(q.topic_name || "")}</span>
              </div>
              <div style="font-size:0.82rem;color:var(--text-secondary);">
                Correct answer: <strong>${escapeHtml(q.options?.[q.correct_index] || "")}</strong>
                ${!q.is_correct && q.student_index !== null ? ` &bull; Your answer: <strong>${escapeHtml(q.options?.[q.student_index] || "")}</strong>` : ""}
              </div>
              ${q.explanation ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:4px;">${escapeHtml(q.explanation)}</div>` : ""}
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  container.querySelector("#res-back").addEventListener("click", onDone);
  container.querySelector("#res-go-planner").addEventListener("click", () => ctx.navigate("planner"));
}
