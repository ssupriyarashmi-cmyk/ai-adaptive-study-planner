/** Assignments page with dedicated Reminder / Alert box and live reminder time calculation. */
import { api, escapeHtml, formatDateTimeReadable, toast } from "../api.js";
import { icon } from "../icons.js";

const REMINDER_PRESETS = [
  { label: "1 hour before", mins: 60 },
  { label: "3 hours before", mins: 180 },
  { label: "6 hours before", mins: 360 },
  { label: "12 hours before", mins: 720 },
  { label: "24 hours before", mins: 1440 },
  { label: "2 days before", mins: 2880 },
  { label: "Custom", mins: -1 },
];

export async function renderAssignmentsView(container) {
  let filterStatus = "All";

  async function loadAndDraw() {
    container.innerHTML = `<div class="card">Loading assignments...</div>`;
    try {
      const [asgRes, courseRes] = await Promise.all([api("/api/assignments"), api("/api/courses")]);
      const assignments = asgRes.assignments || [];
      const courses = courseRes.courses || [];

      const filtered = assignments.filter((a) => {
        if (filterStatus === "All") return true;
        if (filterStatus === "Completed") return a.status === "Completed";
        return a.status !== "Completed";
      });

      const defaultDeadline = (() => {
        const d = new Date(Date.now() + 3 * 86400000);
        d.setHours(17, 0, 0, 0);
        const pad = (n) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      })();

      container.innerHTML = `
        <div class="dash-split">
          <!-- Assignment Creation Form with Reminder / Alert Box -->
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">${icon("plus", 18)} Add Assignment</div>
                <div class="card-subtitle">Track deadlines and configure reminders before submission</div>
              </div>
            </div>
            <form id="asg-form" class="form-grid">
              <div class="field">
                <label>Assignment Title</label>
                <input class="input" name="title" placeholder="e.g. Unit 2 Record" required />
              </div>

              <div class="grid-2">
                <div class="field">
                  <label>Subject</label>
                  <select class="select" name="course_id" required>
                    ${courses.length ? courses.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("") : `<option value="">Add a subject first</option>`}
                  </select>
                </div>
                <div class="field">
                  <label>Priority</label>
                  <select class="select" name="priority">
                    <option value="High">High</option>
                    <option value="Medium" selected>Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div class="grid-2">
                <div class="field">
                  <label>Submission Deadline</label>
                  <input class="input" type="datetime-local" id="asg-deadline" name="deadline" value="${defaultDeadline}" required />
                </div>
                <div class="field">
                  <label>Completion Status</label>
                  <select class="select" name="status">
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>

              <div class="field">
                <label>Description</label>
                <textarea class="textarea" name="description" rows="2" placeholder="Optional notes or submission requirements"></textarea>
              </div>

              <!-- Reminder / Alert Box -->
              <div class="reminder-box">
                <div class="row" style="gap:8px;font-weight:750;color:var(--primary);">
                  ${icon("bell", 17)} Reminder / Alert
                </div>
                <div style="font-size:0.86rem;font-weight:620;margin-top:4px;">
                  When should we remind you before the submission deadline?
                </div>
                <div class="reminder-options" id="rem-options">
                  ${REMINDER_PRESETS.map(
                    (p) => `
                    <button type="button" class="radio-chip ${p.mins === 1440 ? "selected" : ""}" data-rem-mins="${p.mins}">
                      ${p.label}
                    </button>
                  `
                  ).join("")}
                </div>
                <div id="custom-rem-wrap" style="display:none;margin-top:10px;">
                  <label style="font-size:0.78rem;font-weight:600;color:var(--text-secondary);">Custom hours before deadline:</label>
                  <input class="input" type="number" id="custom-rem-hours" min="1" max="336" value="48" style="max-width:160px;margin-top:4px;padding:7px 10px;" />
                </div>
                <div id="rem-preview" style="margin-top:12px;padding:10px 12px;border-radius:10px;background:#fff;border:1px solid #d5dcfa;font-size:0.82rem;"></div>
              </div>

              <button type="submit" class="btn btn-primary" ${courses.length ? "" : "disabled"}>
                ${icon("plus", 16)} Save Assignment &amp; Set Reminder
              </button>
            </form>
          </div>

          <!-- Assignments List -->
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">${icon("assignments", 18)} Your Assignments (${assignments.length})</div>
                <div class="card-subtitle">Simple task tracking with automated reminder alerts</div>
              </div>
              <div class="tabs">
                ${["All", "Pending", "Completed"].map((tab) => `<button class="tab-btn ${filterStatus === tab ? "active" : ""}" data-filter="${tab}">${tab}</button>`).join("")}
              </div>
            </div>

            <div class="stack" style="gap:10px;">
              ${filtered.length ? filtered.map((a) => {
                const isDone = a.status === "Completed";
                const prioCls = a.priority === "High" ? "pill-danger" : a.priority === "Medium" ? "pill-warning" : "pill-neutral";
                const statCls = isDone ? "pill-success" : a.status === "In Progress" ? "pill-blue" : "pill-neutral";
                return `
                  <div style="padding:14px;border-radius:14px;border:1px solid var(--border);background:${isDone ? "#fafbfd" : "var(--surface)"};opacity:${isDone ? "0.75" : "1"};">
                    <div class="between" style="margin-bottom:6px;">
                      <div class="row" style="gap:8px;">
                        <span style="width:10px;height:10px;border-radius:50%;background:${escapeHtml(a.course_color || "#6366F1")};"></span>
                        <span style="font-weight:750;font-size:0.98rem;text-decoration:${isDone ? "line-through" : "none"};">${escapeHtml(a.title)}</span>
                      </div>
                      <div class="row" style="gap:6px;">
                        <span class="pill ${prioCls}">${escapeHtml(a.priority)}</span>
                        <span class="pill ${statCls}">${escapeHtml(a.status)}</span>
                      </div>
                    </div>
                    ${a.description ? `<p style="font-size:0.83rem;color:var(--text-secondary);margin-bottom:8px;">${escapeHtml(a.description)}</p>` : ""}
                    <div class="between" style="font-size:0.8rem;color:var(--text-muted);padding-top:8px;border-top:1px solid var(--border);">
                      <div>
                        <strong>${escapeHtml(a.course_name)}</strong> &bull; Due: <strong>${formatDateTimeReadable(a.deadline)}</strong>
                        <br/>
                        <span style="color:var(--primary);">Reminder: ${formatDateTimeReadable(a.reminder_time)}</span>
                      </div>
                      <div class="row" style="gap:6px;">
                        <button class="btn btn-sm ${isDone ? "btn-secondary" : "btn-soft"}" data-toggle-asg="${a.id}" data-curr="${escapeHtml(a.status)}">
                          ${isDone ? "Reopen" : "Complete"}
                        </button>
                        <button class="btn btn-sm btn-danger-soft" data-del-asg="${a.id}">${icon("trash", 14)}</button>
                      </div>
                    </div>
                  </div>
                `;
              }).join("") : `<div style="padding:24px;text-align:center;color:var(--text-muted);">No assignments in this view.</div>`}
            </div>
          </div>
        </div>
      `;

      let selectedPreset = 1440;
      const deadlineInput = container.querySelector("#asg-deadline");
      const customWrap = container.querySelector("#custom-rem-wrap");
      const customHours = container.querySelector("#custom-rem-hours");
      const previewEl = container.querySelector("#rem-preview");

      function updateReminderPreview() {
        const mins = selectedPreset === -1 ? Math.max(1, Number(customHours.value || 1)) * 60 : selectedPreset;
        const dl = new Date(deadlineInput.value);
        if (Number.isNaN(dl.getTime())) {
          previewEl.textContent = "Select a submission deadline to preview reminder time.";
          return;
        }
        const rem = new Date(dl.getTime() - mins * 60000);
        const label = selectedPreset === -1 ? `${Math.round(mins / 60)} hours before` : REMINDER_PRESETS.find((p) => p.mins === selectedPreset)?.label;
        previewEl.innerHTML = `
          <div><strong>Submission:</strong> ${formatDateTimeReadable(dl.toISOString())}</div>
          <div><strong>Reminder:</strong> ${escapeHtml(label)}</div>
          <div style="color:var(--primary);font-weight:700;"><strong>Reminder time:</strong> ${formatDateTimeReadable(rem.toISOString())}</div>
        `;
      }

      container.querySelectorAll("[data-rem-mins]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedPreset = Number(btn.dataset.remMins);
          container.querySelectorAll("[data-rem-mins]").forEach((x) => x.classList.remove("selected"));
          btn.classList.add("selected");
          customWrap.style.display = selectedPreset === -1 ? "block" : "none";
          updateReminderPreview();
        });
      });

      deadlineInput?.addEventListener("change", updateReminderPreview);
      customHours?.addEventListener("input", updateReminderPreview);
      updateReminderPreview();

      container.querySelector("#asg-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const remMins = selectedPreset === -1 ? Math.max(1, Number(customHours.value || 1)) * 60 : selectedPreset;
        try {
          await api("/api/assignments", {
            method: "POST",
            body: {
              title: fd.get("title"),
              course_id: Number(fd.get("course_id")),
              priority: fd.get("priority"),
              deadline: fd.get("deadline"),
              status: fd.get("status"),
              description: fd.get("description"),
              reminder_minutes_before: remMins,
            },
          });
          toast("Assignment saved with reminder alert!", "success");
          loadAndDraw();
        } catch (err) {
          toast(err.message, "error");
        }
      });

      container.querySelectorAll("[data-filter]").forEach((b) => {
        b.addEventListener("click", () => {
          filterStatus = b.dataset.filter;
          loadAndDraw();
        });
      });

      container.querySelectorAll("[data-toggle-asg]").forEach((b) => {
        b.addEventListener("click", async () => {
          const nextStatus = b.dataset.curr === "Completed" ? "Pending" : "Completed";
          await api(`/api/assignments/${b.dataset.toggleAsg}`, {
            method: "PUT",
            body: { status: nextStatus },
          });
          toast(`Assignment marked ${nextStatus}.`, "success");
          loadAndDraw();
        });
      });

      container.querySelectorAll("[data-del-asg]").forEach((b) => {
        b.addEventListener("click", async () => {
          await api(`/api/assignments/${b.dataset.delAsg}`, { method: "DELETE" });
          toast("Assignment deleted.", "info");
          loadAndDraw();
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card">Error loading assignments: ${escapeHtml(err.message)}</div>`;
    }
  }

  loadAndDraw();
}
