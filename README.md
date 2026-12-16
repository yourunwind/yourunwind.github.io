# FitStreak — Fitness, Activity & Student Wellness Tracker

A responsive, local-first web app for students to log workouts, track a weekly active-minutes goal, keep streaks, and balance sleep, study, food and hydration. No login: everything is stored in your browser (localStorage) and works in incognito. All sample data is fictional.

**Live site:** https://yourfitstreak.github.io/ — works on laptop and phone.

## Features
- **Add/Edit/Delete activities**: strict validation (no blanks, decimals, scientific notation, signs, impossible or future dates) with inline errors, plus a 6-second Undo on delete.
- **History**: newest first, keyword search, category filter, 7/30/All or custom date range (with a "Swap dates" fix for inverted ranges), CSV export of the filtered list.
- **Dashboard**: opens with a blunt, honest motivational quote (a new one each day, or tap to see another) instead of a greeting; weekly goal progress (rolling last 7 days including today), remaining minutes, active days X/7, streak, average energy, minutes-by-type chart (click a row to open History), and a 4-week comparison.
- **7-day cadence chart**: the axis scales to the data (minutes, then hours: a 180-minute day fits with room for its label) and the pace value sits in the legend so nothing collides. When one day dwarfs the rest, a "Zoom in" view keeps normal days readable and draws the big day clipped, still labelled with its real value.
- **Alerts**: "No activity logged for 3 days. Time to move!", 2-day warning, streak prompt, pace ("You're X minutes short of this week's goal."), energy booster.
- **Food planner**: 386 dishes across 8 cuisines. Every dish shows its quantity (≈ grams or ml per serving) and has a simple written recipe: ingredients with amounts plus 3–4 short steps. Diet filter: All / Veg only / Non-veg only. Servings go from ½ to 4 in half steps, both when adding and on items already logged, and the recipe's quantity and ingredient amounts scale with them. Also custom dishes and workout-aware recovery picks.
- **Timers and alarm**: Study Zone has Pomodoro, Exam Sprint, Deep Focus, Stopwatch and a fully **Custom** mode (any focus length 1–240 min, break 0–60 min; 0 = no break). The Movement Timer also has a "Your own timer" length (1–240 min) that rings when reached. A live countdown for the running timer and the next reminder shows in the header on every page (top bar on phones). The alarm really rings when a timer ends, on any page, with three ringtones (Chime, Alarm, Marimba), a test button and "Stop sound". Browsers block sound until you interact, so the app unlocks audio on your first tap or key press.
- **Extras**: readiness rings, hydration goal (35 ml/kg + 10 ml per active minute + climate), study tasks and manual log, sleep/study/recovery balance, milestones and badges, reminders (water, movement, posture, wind-down), JSON backup/restore, health-data import (CSV/JSON with dedupe), optional cloud sync code, light/dark theme.
- **AI Coach** (optional): when the server has `ANTHROPIC_API_KEY`, the coach uses Claude; otherwise it falls back to built-in coaching computed from your data. Only your nickname and weekly summary numbers are sent, never notes or history.

## Run locally
Requires Node.js 20+.
```
npm install
npm run dev            # http://localhost:8787 (Express + Vite dev middleware)
npm test               # Vitest unit tests
npm run build          # type-check + production build to dist/
npm start              # serve dist/ with the API on port 8787
```
To enable the AI coach, copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`. **Never commit `.env` or any key.**

## Deploy (GitHub Pages)
Every push to `main` runs `.github/workflows/deploy-pages.yml`: lint → tests → `npm run build:pages` → publish `dist/` to GitHub Pages.
`build:pages` builds with `VITE_STATIC=1` (from `.env.pages`): Pages is static hosting with no server, so the app skips API calls. The AI coach uses its built-in offline coaching there, and cloud sync points you to JSON backup. Everything else works exactly as locally.

## Tools, libraries and AI used
- **AI**: Claude Code (Anthropic), running Claude Opus 5.5, was used to design and write the code, tests and this README. The in-app coach optionally calls the Claude API (`claude-opus-5-5`).
- **Front end**: React 19, TypeScript 5, Vite 7, Tailwind CSS 4 (`@tailwindcss/vite`), lucide-react icons, Inter font (`@fontsource-variable/inter`). Ringtones are generated with the browser's built-in Web Audio API (no audio files). The quotes and recipes were written for this project.
- **Server**: Node.js, Express 5, tsx, `@anthropic-ai/sdk`.
- **Quality**: Vitest, ESLint 9 (typescript-eslint, eslint-plugin-react-hooks, eslint-plugin-react-refresh).
- **Hosting & tooling**: Git, GitHub, GitHub CLI, GitHub Actions (`actions/checkout`, `setup-node`, `configure-pages`, `upload-pages-artifact`, `deploy-pages`), GitHub Pages.
