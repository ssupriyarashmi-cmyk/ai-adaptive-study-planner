/** Public Landing Page (First Page for unauthenticated visitors). */
import { icon } from "../icons.js";

export function renderLandingView(container, navigateToRoute) {
  container.innerHTML = `
    <div class="landing-page">
      <!-- Top Navigation -->
      <header class="landing-nav">
        <div class="landing-nav-inner">
          <a href="/" data-route="/" class="row" style="gap:10px;color:var(--text);">
            <div class="brand-logo" style="width:36px;height:36px;">${icon("logo", 19)}</div>
            <div>
              <div style="font-weight:800;font-size:1.05rem;letter-spacing:-0.02em;">Study Planner</div>
              <div style="font-size:0.7rem;color:var(--text-muted);font-weight:600;">Adaptive Study AI</div>
            </div>
          </a>

          <nav class="landing-links">
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
          </nav>

          <div class="row" style="gap:10px;">
            <button type="button" class="btn btn-secondary btn-sm" data-route="/login">Sign In</button>
            <button type="button" class="btn btn-primary btn-sm" data-route="/signup">Get Started</button>
          </div>
        </div>
      </header>

      <!-- Hero Section -->
      <section class="landing-section" style="padding-top:54px;padding-bottom:44px;">
        <div class="landing-hero-grid">
          <div>
            <span class="pill pill-primary">${icon("sparkles", 14)} AI-Powered Adaptive Study System</span>
            <h1 class="landing-hero-title">
              Study Smarter.<br/><span class="gradient-text">Improve Faster.</span>
            </h1>
            <p style="font-size:1.06rem;color:var(--text-secondary);max-width:520px;line-height:1.65;margin-bottom:26px;">
              Study Planner doesn't just tell you when to study. It analyzes your mock quiz performance at the <strong>topic level</strong>, pinpoints weak areas, and automatically adapts your future study timetable as you improve.
            </p>
            <div class="row" style="gap:12px;">
              <button type="button" class="btn btn-primary" style="padding:12px 24px;font-size:0.96rem;" data-route="/signup">
                Get Started ${icon("arrowRight", 17)}
              </button>
              <button type="button" class="btn btn-secondary" style="padding:12px 22px;font-size:0.96rem;" data-route="/login">
                Sign In
              </button>
            </div>
            <div class="row" style="margin-top:22px;gap:18px;font-size:0.83rem;color:var(--text-muted);">
              <span class="row" style="gap:5px;">${icon("check", 15)} Topic-level quiz analysis</span>
              <span class="row" style="gap:5px;">${icon("check", 15)} Automatic timetable adaptation</span>
              <span class="row" style="gap:5px;">${icon("check", 15)} Assignment reminders</span>
            </div>
          </div>

          <!-- Dashboard Mockup Preview -->
          <div class="mockup-window">
            <div class="mockup-bar">
              <div class="mockup-dots"><span></span><span></span><span></span></div>
              <span class="pill pill-violet">${icon("sparkles", 12)} Adaptive Plan Preview</span>
            </div>

            <div class="stack" style="gap:12px;">
              <div style="padding:13px 15px;border-radius:14px;background:linear-gradient(135deg,#5b5ce6,#7c3aed);color:#fff;">
                <div class="between" style="font-size:0.78rem;opacity:0.9;margin-bottom:4px;">
                  <span>TODAY'S ADAPTIVE SCHEDULE</span>
                  <span>3h 00m / day</span>
                </div>
                <div style="font-weight:750;font-size:0.98rem;">Prioritized: Chemical Bonding &amp; Thermodynamics</div>
              </div>

              <div class="stack" style="gap:8px;">
                <div class="between" style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);font-size:0.84rem;">
                  <div>
                    <div style="font-weight:700;">6:00 PM – 6:45 PM &bull; Mathematics</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">Trigonometry &bull; Strong (88%)</div>
                  </div>
                  <span class="pill pill-neutral">-15 min</span>
                </div>
                <div class="between" style="padding:10px 12px;border-radius:12px;background:#f5f3ff;border:1px solid #ddd6fe;font-size:0.84rem;">
                  <div>
                    <div style="font-weight:700;color:var(--primary);">6:45 PM – 8:15 PM &bull; Chemistry</div>
                    <div style="font-size:0.75rem;color:var(--text-secondary);">Chemical Bonding (45% &rarr; 72%) &bull; Exam in 6d</div>
                  </div>
                  <span class="pill pill-violet">+30 min</span>
                </div>
                <div class="between" style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border);font-size:0.84rem;">
                  <div>
                    <div style="font-weight:700;">8:15 PM – 9:00 PM &bull; Physics</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">Mechanics &bull; Lab Record due in 3d</div>
                  </div>
                  <span class="pill pill-blue">45 min</span>
                </div>
              </div>

              <div style="padding:11px 13px;border-radius:12px;background:var(--blue-soft);border:1px solid #bfdbfe;font-size:0.8rem;color:#1e40af;">
                <strong>AI Insight:</strong> Chemical Bonding improved from 45% to 72% across 3 quizzes. Continue focused practice while balancing Thermodynamics.
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Features Section -->
      <section class="landing-section" id="features" style="padding-top:24px;">
        <div style="text-align:center;max-width:640px;margin:0 auto 30px;">
          <span class="pill pill-blue">Built for Real Academic Progress</span>
          <h2 style="font-size:1.85rem;font-weight:800;letter-spacing:-0.025em;margin-top:10px;">Everything You Need in One Smart Workspace</h2>
          <p class="card-subtitle" style="font-size:0.95rem;margin-top:6px;">Replace static schedules with an adaptive loop that responds to your mock test results and exam deadlines.</p>
        </div>

        <div class="grid-4">
          <div class="card stack" style="gap:10px;">
            <div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary);">${icon("sparkles", 22)}</div>
            <h3 style="font-size:1.02rem;font-weight:750;">Adaptive Learning</h3>
            <p style="font-size:0.86rem;color:var(--text-secondary);">Identifies weak topics across multiple quizzes, distinguishes improving topics from consistently weak ones, and explains every adjustment.</p>
          </div>
          <div class="card stack" style="gap:10px;">
            <div class="kpi-icon" style="background:var(--violet-soft);color:var(--violet);">${icon("planner", 22)}</div>
            <h3 style="font-size:1.02rem;font-weight:750;">Smart Scheduling</h3>
            <p style="font-size:0.86rem;color:var(--text-secondary);">Enter how many hours you can study daily. Our scheduler balances weak topics, exam proximity, and assignment deadlines without overloading your day.</p>
          </div>
          <div class="card stack" style="gap:10px;">
            <div class="kpi-icon" style="background:var(--blue-soft);color:var(--blue);">${icon("tests", 22)}</div>
            <h3 style="font-size:1.02rem;font-weight:750;">Quiz Analysis</h3>
            <p style="font-size:0.86rem;color:var(--text-secondary);">Generate topic-tagged AI mock quizzes or upload your own questions. Get instant strong/weak topic breakdowns after every attempt.</p>
          </div>
          <div class="card stack" style="gap:10px;">
            <div class="kpi-icon" style="background:var(--success-soft);color:var(--success);">${icon("progress", 22)}</div>
            <h3 style="font-size:1.02rem;font-weight:750;">Progress Tracking</h3>
            <p style="font-size:0.86rem;color:var(--text-secondary);">Visualize multi-quiz topic trajectories with trend charts, assignment deadline reminders, and course mastery metrics.</p>
          </div>
        </div>
      </section>

      <!-- How It Works Section -->
      <section class="landing-section" id="how-it-works" style="padding-top:16px;">
        <div class="card" style="padding:28px;border-radius:24px;">
          <div style="text-align:center;margin-bottom:24px;">
            <span class="pill pill-violet">How It Works</span>
            <h2 style="font-size:1.7rem;font-weight:800;margin-top:8px;">The Continuous Adaptive Loop</h2>
          </div>

          <div class="how-steps-grid">
            ${[
              ["1. Plan", "Add your subjects, topics, upcoming exams, and daily study hours to generate your baseline plan."],
              ["2. Study", "Follow clear, time-boxed topic sessions tailored to your preferred daily study window."],
              ["3. Test", "Take an AI-generated or custom mock quiz on the exact topics you are preparing for."],
              ["4. Analyze", "See topic-level scores, trends across attempts, strong areas, and weak spots."],
              ["5. Adapt", "Your future timetable automatically shifts extra minutes to weak topics and urgent exams."],
            ].map(([title, desc]) => `
              <div style="padding:16px;border-radius:16px;background:var(--surface-subtle);border:1px solid var(--border);">
                <div style="font-weight:800;color:var(--primary);margin-bottom:6px;">${title}</div>
                <p style="font-size:0.83rem;color:var(--text-secondary);line-height:1.55;">${desc}</p>
              </div>
            `).join("")}
          </div>

          <div style="text-align:center;margin-top:24px;">
            <button type="button" class="btn btn-primary" style="padding:11px 24px;" data-route="/signup">
              Create Your Free Student Account ${icon("arrowRight", 16)}
            </button>
          </div>
        </div>
      </section>

      <!-- Footer -->
      <footer class="landing-footer">
        <div class="between" style="max-width:1200px;margin:0 auto;font-size:0.85rem;color:var(--text-muted);">
          <div class="row" style="gap:8px;">
            <strong style="color:var(--text);">Study Planner</strong>
            <span>&bull; AI-Powered Adaptive Study System</span>
          </div>
          <div class="row" style="gap:16px;">
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
            <a href="/login" data-route="/login">Sign In</a>
            <a href="/signup" data-route="/signup">Get Started</a>
          </div>
        </div>
      </footer>
    </div>
  `;

  container.querySelectorAll("[data-route]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigateToRoute(el.dataset.route);
    });
  });
}
