/** Dedicated Live Study Session Interface with Countdown Timer, Break Timer, and Concept Clarity Feedback. */
import { api, escapeHtml, formatTime12, toast } from "../api.js";
import { icon } from "../icons.js";

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export function openStudySessionModal(session, nextBreakSession, onSessionUpdated) {
  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot) return;

  const isBreakInitially = session.session_type && session.session_type !== "study";
  let mode = isBreakInitially ? "break" : "study"; // 'study' | 'feedback' | 'break'
  let activeSess = { ...session };

  const totalStudySecs = Math.max(60, (activeSess.duration_minutes || 25) * 60);
  let elapsedStudySecs = Math.min(totalStudySecs, Math.max(0, Number(activeSess.actual_seconds_spent) || 0));
  let remainingStudySecs = Math.max(0, totalStudySecs - elapsedStudySecs);

  const totalBreakSecs = Math.max(60, ((isBreakInitially ? activeSess.duration_minutes : nextBreakSession?.duration_minutes) || 5) * 60);
  let remainingBreakSecs = totalBreakSecs;

  let running = false;
  let timerId = null;

  function stopTimer() {
    running = false;
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function persistElapsed() {
    if (mode !== "study") return;
    api(`/api/sessions/${activeSess.id}/progress`, {
      method: "PUT",
      body: { actual_seconds_spent: elapsedStudySecs },
    }).catch(() => {});
  }

  function startTimer() {
    if (running) return;
    running = true;
    timerId = setInterval(() => {
      if (mode === "study") {
        if (remainingStudySecs > 0) {
          remainingStudySecs -= 1;
          elapsedStudySecs += 1;
          if (elapsedStudySecs % 15 === 0) persistElapsed();
          updateClockDom();
        }
        if (remainingStudySecs <= 0) {
          stopTimer();
          persistElapsed();
          toast("Study session timer complete! Please record your concept clarity.", "success");
          mode = "feedback";
          draw();
        }
      } else if (mode === "break") {
        if (remainingBreakSecs > 0) {
          remainingBreakSecs -= 1;
          updateClockDom();
        }
        if (remainingBreakSecs <= 0) {
          stopTimer();
          toast("Break complete! Ready for your next study block.", "info");
          if (isBreakInitially) {
            api(`/api/sessions/${activeSess.id}/toggle`, { method: "PUT" }).catch(() => {});
          }
          closeModal(true);
        }
      }
    }, 1000);
    draw();
  }

  function pauseTimer() {
    stopTimer();
    persistElapsed();
    draw();
  }

  function closeModal(shouldRefresh = false) {
    stopTimer();
    persistElapsed();
    modalRoot.innerHTML = "";
    if (shouldRefresh && onSessionUpdated) onSessionUpdated();
  }

  function updateClockDom() {
    const clockEl = modalRoot.querySelector("#sess-clock");
    const subEl = modalRoot.querySelector("#sess-remaining-label");
    const barEl = modalRoot.querySelector("#sess-progress-fill");
    if (!clockEl) return;
    if (mode === "study") {
      clockEl.textContent = formatClock(remainingStudySecs);
      if (subEl) subEl.textContent = `Remaining: ${formatClock(remainingStudySecs)} of ${activeSess.duration_minutes} min`;
      if (barEl) barEl.style.width = `${Math.min(100, Math.round((elapsedStudySecs / totalStudySecs) * 100))}%`;
    } else if (mode === "break") {
      clockEl.textContent = formatClock(remainingBreakSecs);
      if (subEl) subEl.textContent = `Break remaining: ${formatClock(remainingBreakSecs)}`;
      if (barEl) barEl.style.width = `${Math.min(100, Math.round(((totalBreakSecs - remainingBreakSecs) / totalBreakSecs) * 100))}%`;
    }
  }

  function draw() {
    const showAiSuggest =
      mode === "study" &&
      activeSess.recommended_technique &&
      activeSess.recommended_technique.toLowerCase() !== (activeSess.study_technique || "").toLowerCase();

    const pct = mode === "study"
      ? Math.min(100, Math.round((elapsedStudySecs / totalStudySecs) * 100))
      : Math.min(100, Math.round(((totalBreakSecs - remainingBreakSecs) / totalBreakSecs) * 100));

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:560px;">
          <div class="between" style="margin-bottom:14px;">
            <div class="row" style="gap:8px;">
              <span class="pill ${mode === "break" ? "pill-success" : "pill-violet"}">
                ${mode === "break" ? icon("coffee", 14) : icon("sparkles", 14)}
                ${mode === "break" ? "Scheduled Break" : escapeHtml(activeSess.study_technique || "Focused Study")}
              </span>
              <span style="font-size:0.78rem;color:var(--text-muted);">${formatTime12(activeSess.start_time)} – ${formatTime12(activeSess.end_time)}</span>
            </div>
            <button type="button" id="sess-close" class="btn btn-sm btn-secondary">&times;</button>
          </div>

          <div style="margin-bottom:16px;">
            <div style="font-size:0.84rem;font-weight:700;color:var(--primary);">${escapeHtml(activeSess.course_name || "Study Session")}</div>
            <h3 style="font-size:1.35rem;font-weight:800;margin-top:2px;">${escapeHtml(activeSess.topic_name || "Core Study")}</h3>
            ${activeSess.technique_reason ? `<p style="font-size:0.82rem;color:var(--text-secondary);margin-top:4px;">${escapeHtml(activeSess.technique_reason)}</p>` : ""}
          </div>

          ${showAiSuggest ? `
            <div style="padding:10px 12px;border-radius:12px;background:var(--primary-soft);border:1px solid #c7d2fe;margin-bottom:14px;" class="between">
              <div style="font-size:0.8rem;">
                <strong>AI Suggestion:</strong> Switch to <strong>${escapeHtml(activeSess.recommended_technique)}</strong> for this topic.
              </div>
              <button type="button" id="sess-accept-ai" class="btn btn-sm btn-primary">Use AI Technique</button>
            </div>
          ` : ""}

          ${mode === "feedback" ? `
            <div class="reminder-box" style="margin-top:6px;">
              <div style="font-weight:800;font-size:1.05rem;margin-bottom:6px;">How well did you understand this topic?</div>
              <p class="card-subtitle" style="margin-bottom:14px;">Your concept clarity feedback is linked to <strong>${escapeHtml(activeSess.topic_name || activeSess.course_name)}</strong> and shapes future AI study techniques &amp; scheduling.</p>
              <div class="stack" style="gap:10px;">
                <button type="button" class="quiz-option" data-clarity="completely_understood">
                  <span class="pill pill-success">1</span>
                  <div>
                    <div style="font-weight:750;">Completely understood</div>
                    <div style="font-size:0.78rem;color:var(--text-muted);">Ready for periodic spaced revision and mock tests</div>
                  </div>
                </button>
                <button type="button" class="quiz-option" data-clarity="partially_understood">
                  <span class="pill pill-warning">2</span>
                  <div>
                    <div style="font-weight:750;">Partially understood</div>
                    <div style="font-size:0.78rem;color:var(--text-muted);">Needs targeted practice problems to solidify</div>
                  </div>
                </button>
                <button type="button" class="quiz-option" data-clarity="still_confused">
                  <span class="pill pill-danger">3</span>
                  <div>
                    <div style="font-weight:750;">Still confused</div>
                    <div style="font-size:0.78rem;color:var(--text-muted);">AI will prioritize conceptual learning &amp; active recall next</div>
                  </div>
                </button>
              </div>
            </div>
          ` : `
            <div style="text-align:center;padding:24px 16px;border-radius:18px;background:var(--surface-subtle);border:1px solid var(--border);margin-bottom:16px;">
              <div id="sess-clock" style="font-size:3.1rem;font-weight:850;letter-spacing:-0.04em;color:${mode === "break" ? "#059669" : "var(--primary)"};font-variant-numeric:tabular-nums;">
                ${formatClock(mode === "break" ? remainingBreakSecs : remainingStudySecs)}
              </div>
              <div id="sess-remaining-label" style="font-size:0.84rem;color:var(--text-muted);margin-top:4px;margin-bottom:14px;">
                ${mode === "break"
                  ? `Break remaining: ${formatClock(remainingBreakSecs)}`
                  : `Remaining: ${formatClock(remainingStudySecs)} of ${activeSess.duration_minutes} min`}
              </div>
              <div class="progress-track" style="max-width:360px;margin:0 auto;">
                <div id="sess-progress-fill" class="progress-fill" style="width:${pct}%;background:${mode === "break" ? "#10b981" : "var(--primary)"};"></div>
              </div>
            </div>

            <div class="between" style="gap:10px;">
              <div class="row" style="gap:8px;">
                ${running ? `
                  <button type="button" id="sess-pause" class="btn btn-secondary">${icon("pause", 16)} Pause</button>
                ` : `
                  <button type="button" id="sess-start" class="btn btn-primary">
                    ${icon("play", 16)} ${elapsedStudySecs > 0 && mode === "study" ? "Resume" : "Start"} Timer
                  </button>
                `}
                ${mode === "study" && nextBreakSession ? `
                  <button type="button" id="sess-switch-break" class="btn btn-soft">${icon("coffee", 16)} Break Timer (${nextBreakSession.duration_minutes}m)</button>
                ` : mode === "break" && !isBreakInitially ? `
                  <button type="button" id="sess-back-study" class="btn btn-soft">Back to Study Timer</button>
                ` : ""}
              </div>

              ${mode === "study" ? `
                <button type="button" id="sess-mark-done" class="btn btn-primary" style="background:linear-gradient(135deg,#10b981,#059669);">
                  ${icon("check", 16)} Mark as Completed
                </button>
              ` : `
                <button type="button" id="sess-finish-break" class="btn btn-secondary">Finish Break</button>
              `}
            </div>
          `}
        </div>
      </div>
    `;

    modalRoot.querySelector("#sess-close")?.addEventListener("click", () => closeModal(true));
    modalRoot.querySelector("#sess-start")?.addEventListener("click", startTimer);
    modalRoot.querySelector("#sess-pause")?.addEventListener("click", pauseTimer);

    modalRoot.querySelector("#sess-switch-break")?.addEventListener("click", () => {
      stopTimer();
      mode = "break";
      draw();
    });
    modalRoot.querySelector("#sess-back-study")?.addEventListener("click", () => {
      stopTimer();
      mode = "study";
      draw();
    });

    modalRoot.querySelector("#sess-accept-ai")?.addEventListener("click", async () => {
      try {
        const res = await api(`/api/sessions/${activeSess.id}/accept-technique`, {
          method: "PUT",
          body: { technique: activeSess.recommended_technique },
        });
        activeSess.study_technique = res.study_technique;
        toast(`Switched session to ${res.study_technique}`, "success");
        draw();
      } catch (err) {
        toast(err.message, "error");
      }
    });

    modalRoot.querySelector("#sess-mark-done")?.addEventListener("click", () => {
      stopTimer();
      persistElapsed();
      mode = "feedback";
      draw();
    });

    modalRoot.querySelector("#sess-finish-break")?.addEventListener("click", async () => {
      stopTimer();
      if (isBreakInitially) {
        await api(`/api/sessions/${activeSess.id}/toggle`, { method: "PUT" }).catch(() => {});
      }
      closeModal(true);
    });

    modalRoot.querySelectorAll("[data-clarity]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const clarity = btn.dataset.clarity;
        try {
          const res = await api(`/api/sessions/${activeSess.id}/complete`, {
            method: "POST",
            body: {
              clarity_feedback: clarity,
              actual_seconds_spent: elapsedStudySecs || totalStudySecs,
            },
          });
          if (res.timetable_updated) {
            toast("Feedback saved! AI updated your upcoming study timetable.", "success");
          } else {
            toast("Session completed and clarity feedback recorded!", "success");
          }
          // If a scheduled break follows right after, offer immediate break timer
          if (nextBreakSession && clarity !== "still_confused") {
            mode = "break";
            activeSess = { ...nextBreakSession };
            remainingBreakSecs = (nextBreakSession.duration_minutes || 5) * 60;
            draw();
            return;
          }
          closeModal(true);
        } catch (err) {
          toast(err.message, "error");
        }
      });
    });
  }

  draw();
}
