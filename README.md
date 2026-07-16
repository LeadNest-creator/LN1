# LeadNest

Lead tracking for solo Australian real estate agents. This is the working v1 app: sign up, add leads, move them through a pipeline, log notes, and see who's due for a follow-up call today.

**Zero external dependencies.** It runs on Node's built-ins only — `http` for the server, the built-in `node:sqlite` module for the database, and `crypto` for password hashing. No `npm install` needed.

## Run it locally

Requires **Node.js 22.5 or newer** (for `node:sqlite`). Check with `node -v`.

```bash
cd leadnest-app
node server.js
```

Then open **http://localhost:3000** and sign up with your first customer's details. That's the account — the pipeline, leads, and notes they see are scoped to their login.

Data is stored in `leadnest.db` (a SQLite file) in this folder, created automatically on first run.

## What's in v1

- **Sign up / log in** — each agent gets their own account and their own pipeline.
- **Pipeline board** — leads move through New → Contacting → Appraisal Booked → Under Offer → Closed Won / Closed Lost. Change stage with one click from the board or the lead's own page.
- **Add a lead** — manual entry today (name, phone, email, suburb, source, next follow-up date). Auto-capture from realestate.com.au/Domain/website forms is the natural next step, not built yet.
- **Lead detail page** — contact info, a running notes/activity log, and a next-follow-up date field.
- **Call today** — a single list of every lead whose follow-up date is due or overdue, oldest first, so the agent always knows who to call next.

## What's deliberately not in v1 (next steps)

- **Real email/lead capture** — hooking up a shared inbox or a webhook from realestate.com.au/Domain so leads land in LeadNest without manual entry. This is the actual "never lose a lead" promise from the landing page and should be next.
- **SMS/email reminders** — right now the "Call today" list is pull-based (the agent has to open the app). A daily digest email or SMS would close the loop.
- **Persistent sessions** — sessions currently live in memory, so a server restart logs everyone out. Fine for one customer; worth moving to a `sessions` table before it matters.
- **Password reset flow.**
- **Multiple team members per agency** (property manager + agent sharing a pipeline).

## Deploying so your customer can actually use it

Right now this only runs on your own machine. To put it on a URL your customer can log into:

1. **Render or Railway (easiest, free tier available):**
   - Push this folder to a GitHub repo.
   - Create a new "Web Service" on [Render](https://render.com) or [Railway](https://railway.app), point it at the repo.
   - Build command: none needed. Start command: `node server.js`.
   - Set environment variable `PORT` (Render/Railway usually set this for you automatically).
   - **Important:** on most of these platforms, the filesystem is *not* persistent across deploys/restarts unless you attach a persistent disk/volume. Attach one and set `DB_PATH` to a path on that volume (e.g. `DB_PATH=/data/leadnest.db`), otherwise your customer's leads will vanish on the next deploy.

2. **A basic VPS (e.g. a small droplet/EC2 instance):** install Node 22+, copy this folder over, run `node server.js` behind a process manager like `pm2`, and put Nginx or Caddy in front of it for HTTPS.

Either way, before real customer data goes in:
- Set a real `SESSION_SECRET`-equivalent — actually, sessions here don't use a signing secret since tokens are random and server-side, but do run behind HTTPS in production (session cookies aren't marked `Secure` yet — flip that on once you're on HTTPS).
- Back up `leadnest.db` regularly (it's a single file — just copy it).

## Project structure

```
server.js       – HTTP server & all routes
db.js           – SQLite schema (users, leads, lead_notes)
auth.js         – password hashing + session handling
render.js       – HTML page templates (no templating engine, just JS functions)
constants.js    – pipeline stages & lead sources
public/style.css – LeadNest brand styling, shared with the landing page
```
