# Study Planner — AI-Powered Adaptive Study System

Study Planner is a responsive, full-stack web application that analyzes a student's mock quiz performance and concept clarity feedback at the **topic level**, recommends personalized study techniques with scheduled breaks, and automatically adapts future study timetables.

> **Plan → Study → Take Mock Test → Analyze Performance → Identify Weak Topics → Adapt Timetable → Improve → Repeat**

## Running the Application

1. Ensure Python 3.10+ is installed (zero external packages required — uses Python's standard library + SQLite).
2. Start the server:
   ```powershell
   python server.py
   ```
3. Open your browser to `http://127.0.0.1:8000`.
4. Click **Get Started** (`/signup`) to register a student account and complete the 4-step onboarding wizard, or **Sign In** (`/login`) with an existing account.

## Running Tests

```powershell
python -m unittest discover -s tests -v
```
