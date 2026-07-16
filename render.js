// Plain-JS HTML templates (no templating engine dependency).

function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layout({ title, currentUser, active, body }) {
  const nav = currentUser ? `
  <header class="topnav">
    <div class="wrap inner">
      <div class="logo"><span class="logo-mark">L</span> LeadNest</div>
      <nav class="links">
        <a href="/pipeline" class="${active === 'pipeline' ? 'active' : ''}">Pipeline</a>
        <a href="/leads" class="${active === 'leads' ? 'active' : ''}">All leads</a>
        <a href="/followups" class="${active === 'followups' ? 'active' : ''}">Call today</a>
        <a href="/leads/new" class="${active === 'new' ? 'active' : ''}">+ Add lead</a>
      </nav>
      <div style="display:flex; align-items:center;">
        <span class="user-chip">${esc(currentUser.name)}${currentUser.agency ? ' · ' + esc(currentUser.agency) : ''}</span>
        <form method="POST" action="/logout" style="margin:0;">
          <button class="btn-ghost" type="submit">Log out</button>
        </form>
      </div>
    </div>
  </header>` : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)} — LeadNest</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
${nav}
<main><div class="wrap">
${body}
</div></main>
</body>
</html>`;
}

function authLogo() {
  return `<div class="auth-logo"><span class="logo-mark" style="width:30px;height:30px;border-radius:8px;background:linear-gradient(135deg,#c1613b,#a34e2d);color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;">L</span> LeadNest</div>`;
}

function loginPage({ error }) {
  const body = `
  <div class="form-narrow">
    ${authLogo()}
    <div class="card">
      <h1 style="margin-bottom:4px;">Welcome back</h1>
      <p class="subtitle">Log in to your pipeline.</p>
      ${error ? `<div class="error-box">${esc(error)}</div>` : ''}
      <form method="POST" action="/login">
        <label>Email</label>
        <input type="email" name="email" required autofocus>
        <label>Password</label>
        <input type="password" name="password" required>
        <button class="btn" type="submit" style="width:100%; justify-content:center; margin-top:22px;">Log in</button>
      </form>
    </div>
    <p class="form-foot">No account yet? <a href="/signup" style="color:#c1613b; font-weight:600;">Sign up</a></p>
  </div>`;
  return layout({ title: 'Log in', currentUser: null, active: '', body });
}

function signupPage({ error }) {
  const body = `
  <div class="form-narrow">
    ${authLogo()}
    <div class="card">
      <h1 style="margin-bottom:4px;">Create your account</h1>
      <p class="subtitle">Set up your LeadNest pipeline in under a minute.</p>
      ${error ? `<div class="error-box">${esc(error)}</div>` : ''}
      <form method="POST" action="/signup">
        <label>Your name</label>
        <input type="text" name="name" required autofocus>
        <label>Agency (optional)</label>
        <input type="text" name="agency" placeholder="e.g. Ray White Newtown">
        <label>Email</label>
        <input type="email" name="email" required>
        <label>Password</label>
        <input type="password" name="password" required minlength="6">
        <button class="btn" type="submit" style="width:100%; justify-content:center; margin-top:22px;">Create account</button>
      </form>
    </div>
    <p class="form-foot">Already have an account? <a href="/login" style="color:#c1613b; font-weight:600;">Log in</a></p>
  </div>`;
  return layout({ title: 'Sign up', currentUser: null, active: '', body });
}

function stageOptions(stages, selected) {
  return stages.map(s => `<option value="${esc(s)}" ${s === selected ? 'selected' : ''}>${esc(s)}</option>`).join('');
}

function pipelinePage({ currentUser, board, STAGES }) {
  const cols = STAGES.map(stage => {
    const leads = board[stage] || [];
    const cards = leads.map(lead => `
      <div class="lead-card">
        <a class="name" href="/leads/${lead.id}">${esc(lead.name)}</a>
        <div class="meta">${esc(lead.source)}${lead.suburb ? ' · ' + esc(lead.suburb) : ''}</div>
        <form method="POST" action="/leads/${lead.id}/stage">
          <select name="stage" onchange="this.form.submit()">
            ${stageOptions(STAGES, lead.stage)}
          </select>
        </form>
      </div>`).join('');
    return `
    <div class="col">
      <h3>${esc(stage)} <span>${leads.length}</span></h3>
      ${cards || `<div style="font-size:12px; color:var(--ink-soft); padding:6px;">No leads here yet</div>`}
    </div>`;
  }).join('');

  const body = `
  <div class="page-head">
    <div>
      <h1>Pipeline</h1>
      <p class="subtitle" style="margin:0;">Every lead, one clean view.</p>
    </div>
    <a href="/leads/new" class="btn">+ Add lead</a>
  </div>
  <div class="board">${cols}</div>`;
  return layout({ title: 'Pipeline', currentUser, active: 'pipeline', body });
}

function leadsNewPage({ currentUser, SOURCES, error }) {
  const opts = SOURCES.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
  const body = `
  <div class="page-head">
    <div>
      <h1>Add a lead</h1>
      <p class="subtitle" style="margin:0;">Manually add a lead. (Auto-capture from realestate.com.au/Domain is coming in a later version.)</p>
    </div>
  </div>
  <div class="card" style="max-width:560px;">
    ${error ? `<div class="error-box">${esc(error)}</div>` : ''}
    <form method="POST" action="/leads">
      <label>Name *</label>
      <input type="text" name="name" required autofocus>
      <label>Phone</label>
      <input type="tel" name="phone" placeholder="04xx xxx xxx">
      <label>Email</label>
      <input type="email" name="email">
      <label>Suburb</label>
      <input type="text" name="suburb">
      <label>Source</label>
      <select name="source">${opts}</select>
      <label>Next follow-up date</label>
      <input type="date" name="next_followup">
      <button class="btn" type="submit" style="margin-top:22px;">Add lead</button>
    </form>
  </div>`;
  return layout({ title: 'Add lead', currentUser, active: 'new', body });
}

function leadsListPage({ currentUser, leads }) {
  let inner;
  if (leads.length === 0) {
    inner = `<div class="card empty-state">No leads yet. <a href="/leads/new" style="color:#c1613b; font-weight:600;">Add your first one.</a></div>`;
  } else {
    const rows = leads.map(lead => `
      <tr>
        <td><a href="/leads/${lead.id}" style="font-weight:600;">${esc(lead.name)}</a></td>
        <td><span class="tag">${esc(lead.stage)}</span></td>
        <td>${esc(lead.source)}</td>
        <td>${esc(lead.suburb) || '—'}</td>
        <td>${esc(lead.next_followup) || '—'}</td>
        <td>${esc(lead.created_at.slice(0, 10))}</td>
      </tr>`).join('');
    inner = `
    <table>
      <thead><tr><th>Name</th><th>Stage</th><th>Source</th><th>Suburb</th><th>Next follow-up</th><th>Added</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }
  const body = `
  <div class="page-head">
    <div>
      <h1>All leads</h1>
      <p class="subtitle" style="margin:0;">${leads.length} total</p>
    </div>
    <a href="/leads/new" class="btn">+ Add lead</a>
  </div>
  ${inner}`;
  return layout({ title: 'All leads', currentUser, active: 'leads', body });
}

function leadDetailPage({ currentUser, lead, notes, STAGES }) {
  const notesHtml = notes.length === 0
    ? `<div class="empty-state" style="padding:30px;">No notes yet.</div>`
    : notes.map(n => `
      <div class="note-item">
        <div class="when">${esc(n.created_at)}</div>
        <div>${esc(n.body)}</div>
      </div>`).join('');

  const body = `
  <div class="page-head">
    <div>
      <span class="tag">${esc(lead.stage)}</span>
      <h1 style="margin-top:6px;">${esc(lead.name)}</h1>
      <p class="subtitle" style="margin:0;">${esc(lead.source)}${lead.suburb ? ' · ' + esc(lead.suburb) : ''}</p>
    </div>
    <a href="/leads" class="btn-ghost" style="text-decoration:none; display:inline-block;">&larr; All leads</a>
  </div>

  <div class="detail-grid">
    <div>
      <div class="card">
        <h4 style="font-size:13px; text-transform:uppercase; letter-spacing:0.03em; color:var(--ink-soft); margin:0 0 14px;">Add a note</h4>
        <form method="POST" action="/leads/${lead.id}/notes">
          <textarea name="body" placeholder="Called, left voicemail, sent appraisal follow-up..." required></textarea>
          <button class="btn btn-sm" type="submit" style="margin-top:12px;">Save note</button>
        </form>
      </div>
      <div class="notes-list">${notesHtml}</div>
    </div>

    <div>
      <div class="card side-card">
        <h4>Contact</h4>
        <div class="kv"><b>Phone</b> ${esc(lead.phone) || '—'}</div>
        <div class="kv"><b>Email</b> ${esc(lead.email) || '—'}</div>
        <div class="kv"><b>Suburb</b> ${esc(lead.suburb) || '—'}</div>
        <div class="kv"><b>Added</b> ${esc(lead.created_at.slice(0, 10))}</div>
      </div>

      <div class="card side-card">
        <h4>Stage</h4>
        <form method="POST" action="/leads/${lead.id}/stage">
          <select name="stage" onchange="this.form.submit()">${stageOptions(STAGES, lead.stage)}</select>
        </form>
      </div>

      <div class="card side-card">
        <h4>Next follow-up</h4>
        <form method="POST" action="/leads/${lead.id}/followup">
          <input type="date" name="next_followup" value="${esc(lead.next_followup) || ''}">
          <button class="btn btn-sm" type="submit" style="margin-top:12px; width:100%; justify-content:center;">Update date</button>
        </form>
      </div>
    </div>
  </div>`;
  return layout({ title: lead.name, currentUser, active: 'leads', body });
}

function followupsPage({ currentUser, due, today }) {
  let inner;
  if (due.length === 0) {
    inner = `<div class="card empty-state">You're all caught up. Nothing due today.</div>`;
  } else {
    const rows = due.map(lead => {
      const badge = lead.next_followup < today
        ? `<span class="due-badge due-overdue">Overdue · ${esc(lead.next_followup)}</span>`
        : `<span class="due-badge due-today">Today</span>`;
      return `
      <tr>
        <td><a href="/leads/${lead.id}" style="font-weight:600;">${esc(lead.name)}</a></td>
        <td><span class="tag">${esc(lead.stage)}</span></td>
        <td>${esc(lead.phone) || '—'}</td>
        <td>${badge}</td>
        <td><a href="/leads/${lead.id}" class="btn btn-sm">Open</a></td>
      </tr>`;
    }).join('');
    inner = `
    <table>
      <thead><tr><th>Name</th><th>Stage</th><th>Phone</th><th>Due</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }
  const body = `
  <div class="page-head">
    <div>
      <h1>Call today</h1>
      <p class="subtitle" style="margin:0;">Leads due or overdue for follow-up, oldest first.</p>
    </div>
  </div>
  ${inner}`;
  return layout({ title: 'Call today', currentUser, active: 'followups', body });
}

module.exports = {
  esc,
  loginPage,
  signupPage,
  pipelinePage,
  leadsNewPage,
  leadsListPage,
  leadDetailPage,
  followupsPage
};
