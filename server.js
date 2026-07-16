// LeadNest — zero-dependency Node.js server.
// Uses only Node built-ins: http, node:sqlite, crypto, querystring.
// Run with: node server.js  (requires Node 22.5+ for node:sqlite)

const http = require('http');
const fs = require('fs');
const path = require('path');
const querystring = require('querystring');

const db = require('./db');
const { STAGES, SOURCES } = require('./constants');
const {
  hashPassword, verifyPassword,
  createSession, getSession, destroySession,
  parseCookies
} = require('./auth');
const render = require('./render');

const PORT = process.env.PORT || 3000;
const COOKIE_NAME = 'leadnest_sid';

// ---------- helpers ----------

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 1e6) req.destroy(); // 1MB cap
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function sendHtml(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function redirect(res, location, cookie) {
  const headers = { Location: location };
  if (cookie) headers['Set-Cookie'] = cookie;
  res.writeHead(302, headers);
  res.end();
}

function sessionCookie(token) {
  return `${COOKIE_NAME}=${token}; HttpOnly; Path=/; Max-Age=${30 * 24 * 60 * 60}; SameSite=Lax`;
}

function clearCookie() {
  return `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0`;
}

function getCurrentUser(req) {
  const cookies = parseCookies(req);
  const sess = getSession(cookies[COOKIE_NAME]);
  if (!sess) return null;
  const user = db.prepare('SELECT id, name, agency, email FROM users WHERE id = ?').get(sess.userId);
  return user || null;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function serveStatic(req, res, pathname) {
  const filePath = path.join(__dirname, 'public', pathname.replace('/', ''));
  if (!filePath.startsWith(path.join(__dirname, 'public'))) {
    res.writeHead(403); res.end(); return true;
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    const type = ext === '.css' ? 'text/css' : ext === '.js' ? 'application/javascript' : 'text/plain';
    res.writeHead(200, { 'Content-Type': type });
    fs.createReadStream(filePath).pipe(res);
    return true;
  }
  return false;
}

// ---------- request handler ----------

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  const method = req.method;

  // Static assets
  if (method === 'GET' && pathname === '/style.css') {
    if (serveStatic(req, res, pathname)) return;
  }

  const currentUser = getCurrentUser(req);

  const requireAuth = () => {
    if (!currentUser) { redirect(res, '/login'); return false; }
    return true;
  };

  let body = {};
  if (method === 'POST') {
    const raw = await readBody(req);
    body = querystring.parse(raw);
  }

  try {
    // ---- root ----
    if (method === 'GET' && pathname === '/') {
      return redirect(res, currentUser ? '/pipeline' : '/login');
    }

    // ---- auth ----
    if (method === 'GET' && pathname === '/signup') {
      if (currentUser) return redirect(res, '/pipeline');
      return sendHtml(res, 200, render.signupPage({ error: null }));
    }

    if (method === 'POST' && pathname === '/signup') {
      const { name, agency, email, password } = body;
      if (!name || !email || !password) {
        return sendHtml(res, 400, render.signupPage({ error: 'Please fill in all required fields.' }));
      }
      const cleanEmail = String(email).toLowerCase().trim();
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
      if (existing) {
        return sendHtml(res, 400, render.signupPage({ error: 'An account with that email already exists.' }));
      }
      const hash = hashPassword(password);
      const info = db.prepare('INSERT INTO users (name, agency, email, password_hash) VALUES (?, ?, ?, ?)')
        .run(String(name).trim(), String(agency || '').trim(), cleanEmail, hash);
      const token = createSession(Number(info.lastInsertRowid));
      return redirect(res, '/pipeline', sessionCookie(token));
    }

    if (method === 'GET' && pathname === '/login') {
      if (currentUser) return redirect(res, '/pipeline');
      return sendHtml(res, 200, render.loginPage({ error: null }));
    }

    if (method === 'POST' && pathname === '/login') {
      const { email, password } = body;
      const cleanEmail = String(email || '').toLowerCase().trim();
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
      if (!user || !verifyPassword(password || '', user.password_hash)) {
        return sendHtml(res, 400, render.loginPage({ error: 'Incorrect email or password.' }));
      }
      const token = createSession(user.id);
      return redirect(res, '/pipeline', sessionCookie(token));
    }

    if (method === 'POST' && pathname === '/logout') {
      const cookies = parseCookies(req);
      destroySession(cookies[COOKIE_NAME]);
      return redirect(res, '/login', clearCookie());
    }

    // ---- pipeline ----
    if (method === 'GET' && pathname === '/pipeline') {
      if (!requireAuth()) return;
      const leads = db.prepare('SELECT * FROM leads WHERE user_id = ? ORDER BY updated_at DESC').all(currentUser.id);
      const boardMap = {};
      STAGES.forEach(s => { boardMap[s] = []; });
      leads.forEach(l => { if (boardMap[l.stage]) boardMap[l.stage].push(l); });
      return sendHtml(res, 200, render.pipelinePage({ currentUser, board: boardMap, STAGES }));
    }

    // ---- lead stage change ----
    const stageMatch = pathname.match(/^\/leads\/(\d+)\/stage$/);
    if (method === 'POST' && stageMatch) {
      if (!requireAuth()) return;
      const { stage } = body;
      if (STAGES.includes(stage)) {
        db.prepare("UPDATE leads SET stage = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
          .run(stage, Number(stageMatch[1]), currentUser.id);
      }
      const ref = req.headers.referer || '/pipeline';
      return redirect(res, ref);
    }

    // ---- lead list ----
    if (method === 'GET' && pathname === '/leads') {
      if (!requireAuth()) return;
      const leads = db.prepare('SELECT * FROM leads WHERE user_id = ? ORDER BY created_at DESC').all(currentUser.id);
      return sendHtml(res, 200, render.leadsListPage({ currentUser, leads }));
    }

    if (method === 'GET' && pathname === '/leads/new') {
      if (!requireAuth()) return;
      return sendHtml(res, 200, render.leadsNewPage({ currentUser, SOURCES, error: null }));
    }

    if (method === 'POST' && pathname === '/leads') {
      if (!requireAuth()) return;
      const { name, phone, email, suburb, source, next_followup } = body;
      if (!name) {
        return sendHtml(res, 400, render.leadsNewPage({ currentUser, SOURCES, error: 'Lead name is required.' }));
      }
      const info = db.prepare(`INSERT INTO leads (user_id, name, phone, email, suburb, source, stage, next_followup)
        VALUES (?, ?, ?, ?, ?, ?, 'New', ?)`)
        .run(currentUser.id, String(name).trim(), phone || '', email || '', suburb || '', source || 'Other', next_followup || null);
      return redirect(res, '/leads/' + info.lastInsertRowid);
    }

    // ---- lead detail ----
    const leadDetailMatch = pathname.match(/^\/leads\/(\d+)$/);
    if (method === 'GET' && leadDetailMatch) {
      if (!requireAuth()) return;
      const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(Number(leadDetailMatch[1]), currentUser.id);
      if (!lead) return redirect(res, '/leads');
      const notes = db.prepare('SELECT * FROM lead_notes WHERE lead_id = ? ORDER BY created_at DESC').all(lead.id);
      return sendHtml(res, 200, render.leadDetailPage({ currentUser, lead, notes, STAGES }));
    }

    const notesMatch = pathname.match(/^\/leads\/(\d+)\/notes$/);
    if (method === 'POST' && notesMatch) {
      if (!requireAuth()) return;
      const leadId = Number(notesMatch[1]);
      const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(leadId, currentUser.id);
      if (!lead) return redirect(res, '/leads');
      const bodyText = (body.body || '').trim();
      if (bodyText) {
        db.prepare('INSERT INTO lead_notes (lead_id, body) VALUES (?, ?)').run(lead.id, bodyText);
        db.prepare("UPDATE leads SET updated_at = datetime('now') WHERE id = ?").run(lead.id);
      }
      return redirect(res, '/leads/' + lead.id);
    }

    const followupMatch = pathname.match(/^\/leads\/(\d+)\/followup$/);
    if (method === 'POST' && followupMatch) {
      if (!requireAuth()) return;
      const leadId = Number(followupMatch[1]);
      const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(leadId, currentUser.id);
      if (!lead) return redirect(res, '/leads');
      db.prepare("UPDATE leads SET next_followup = ?, updated_at = datetime('now') WHERE id = ?")
        .run(body.next_followup || null, lead.id);
      return redirect(res, '/leads/' + lead.id);
    }

    // ---- follow-ups ----
    if (method === 'GET' && pathname === '/followups') {
      if (!requireAuth()) return;
      const today = todayStr();
      const due = db.prepare(`SELECT * FROM leads WHERE user_id = ? AND next_followup IS NOT NULL AND next_followup <= ?
        AND stage NOT IN ('Closed Won', 'Closed Lost') ORDER BY next_followup ASC`).all(currentUser.id, today);
      return sendHtml(res, 200, render.followupsPage({ currentUser, due, today }));
    }

    // ---- 404 ----
    sendHtml(res, 404, '<h1>404 — Not found</h1><p><a href="/">Go home</a></p>');
  } catch (err) {
    console.error(err);
    sendHtml(res, 500, '<h1>500 — Something went wrong</h1>');
  }
});

server.listen(PORT, () => {
  console.log(`LeadNest running at http://localhost:${PORT}`);
});
