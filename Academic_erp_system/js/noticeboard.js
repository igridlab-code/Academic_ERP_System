/* ============================================
   AcademIQ ERP — Notice Board Module Logic
   ============================================ */

let currentCategory = 'all';
let allNotices = [];
let userRole   = '';

document.addEventListener('DOMContentLoaded', () => {
  const session = Auth.getSession();
  if (!session) { window.location.href = '../index.html'; return; }
  Dashboard.session = session;
  Dashboard.init(session.role);
  userRole = session.role;
  buildSidebarNav(session.role);

  // Show post button for admin and staff
  if (session.role !== 'student') {
    document.getElementById('post-notice-btn').style.display = '';
  }

  allNotices = DB.get(DB.KEYS.notices).sort((a,b) => new Date(b.date) - new Date(a.date));
  loadNoticeStats();
  renderNotices(allNotices);
});

function buildSidebarNav(role) {
  const nav = document.getElementById('sidebar-nav');
  if (role === 'admin') {
    nav.innerHTML = `
      <div class="nav-section-label">Main</div>
      <a href="admin-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
      <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
      <a href="registration.html" class="nav-item"><span class="nav-icon">📝</span><span class="nav-label">Registration</span></a>
      <div class="nav-section-label">Academics</div>
      <a href="attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">Attendance</span></a>
      <a href="marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">Marks</span></a>
      <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
      <div class="nav-section-label">Communication</div>
      <a href="noticeboard.html" class="nav-item active"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`;
  } else if (role === 'staff') {
    nav.innerHTML = `
      <div class="nav-section-label">Main</div>
      <a href="staff-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
      <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
      <div class="nav-section-label">Academics</div>
      <a href="attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">Attendance</span></a>
      <a href="marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">Marks</span></a>
      <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
      <div class="nav-section-label">Communication</div>
      <a href="noticeboard.html" class="nav-item active"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`;
  } else {
    nav.innerHTML = `
      <div class="nav-section-label">Main</div>
      <a href="student-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
      <a href="my-profile.html" class="nav-item"><span class="nav-icon">👤</span><span class="nav-label">My Profile</span></a>
      <div class="nav-section-label">Academics</div>
      <a href="my-attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">My Attendance</span></a>
      <a href="my-marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">My Marks</span></a>
      <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
      <div class="nav-section-label">Communication</div>
      <a href="noticeboard.html" class="nav-item active"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`;
  }
}

function loadNoticeStats() {
  const notices = allNotices;
  const cats = { urgent: 0, important: 0, info: 0, general: 0 };
  notices.forEach(n => { cats[n.category] = (cats[n.category] || 0) + 1; });
  document.getElementById('notice-stats').innerHTML = `
    ${renderStatCard('📢', notices.length, 'Total Notices', '', '')}
    ${renderStatCard('🔴', cats.urgent || 0, 'Urgent', '', 'down')}
    ${renderStatCard('⚠️', cats.important || 0, 'Important', '', '')}
    ${renderStatCard('ℹ️', (cats.info || 0) + (cats.general || 0), 'Info / General', '', 'up')}
  `;
}

function renderNotices(notices) {
  const container = document.getElementById('notices-container');
  if (!notices.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📢</div>
        <h3>No Notices Found</h3>
        <p>No notices match the current filter.</p>
      </div>`;
    return;
  }

  const catConfig = {
    urgent:    { badge: 'danger',  icon: '🔴', label: 'URGENT' },
    important: { badge: 'warning', icon: '⚠️', label: 'IMPORTANT' },
    info:      { badge: 'info',    icon: 'ℹ️',  label: 'INFO' },
    general:   { badge: 'teal',    icon: '📌',  label: 'GENERAL' },
  };

  container.innerHTML = notices.map((n, i) => {
    const cfg  = catConfig[n.category] || catConfig.general;
    const canEdit = userRole === 'admin' || (userRole === 'staff' && n.authorRole === 'staff');
    return `
      <div class="notice-card ${n.category}" style="animation:fadeInUp 0.35s ease ${i * 0.06}s both">
        <div class="notice-header">
          <div style="flex:1">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
              ${renderBadge(cfg.label, cfg.badge)}
              ${n.views ? `<span style="font-size:0.72rem;color:var(--text-muted)">👁️ ${n.views} views</span>` : ''}
            </div>
            <div class="notice-title">${n.title}</div>
            <div class="notice-meta">
              <span>📅 ${formatDate(n.date)}</span>
              <span>•</span>
              <span>✍️ ${n.author}</span>
              <span>•</span>
              <span style="text-transform:capitalize">${n.authorRole}</span>
            </div>
          </div>
          ${canEdit ? `
            <div style="display:flex;gap:6px;flex-shrink:0">
              <button class="btn-icon" onclick="editNotice(${n.id})" title="Edit">✏️</button>
              <button class="btn-icon" onclick="deleteNotice(${n.id})" title="Delete" style="color:var(--danger)">🗑️</button>
            </div>` : ''}
        </div>
        <div class="notice-body">${n.content}</div>
      </div>`;
  }).join('');
}

function filterNotices(query) {
  const q = query.toLowerCase();
  const filtered = allNotices.filter(n =>
    (currentCategory === 'all' || n.category === currentCategory) &&
    (n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q))
  );
  renderNotices(filtered);
}

function filterByCategory(cat, btn) {
  currentCategory = cat;
  document.querySelectorAll('.role-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  const q = document.getElementById('notice-search').value;
  filterNotices(q);
}

function openPostNotice() {
  const session = Dashboard.session;
  Modal.open(`
    <div class="form-group">
      <label>Notice Title</label>
      <input type="text" id="notice-title" placeholder="Enter a clear, concise title" />
    </div>
    <div class="form-group">
      <label>Category</label>
      <select id="notice-cat">
        <option value="general">📌 General</option>
        <option value="info">ℹ️ Info</option>
        <option value="important">⚠️ Important</option>
        <option value="urgent">🔴 Urgent</option>
      </select>
    </div>
    <div class="form-group">
      <label>Content</label>
      <textarea id="notice-content" placeholder="Write the full notice content here…" rows="6"></textarea>
    </div>
    <div class="modal-footer">
      <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
      <button class="btn-primary" onclick="saveNotice()">📢 Post Notice</button>
    </div>
  `, '📢 Post New Notice');
}

function saveNotice() {
  const title   = document.getElementById('notice-title')?.value.trim();
  const content = document.getElementById('notice-content')?.value.trim();
  const cat     = document.getElementById('notice-cat')?.value || 'general';
  const session = Dashboard.session;

  if (!title || !content) {
    Toast.warning('Required Fields', 'Please fill in the title and content.');
    return;
  }

  const notice = {
    id:         DB.nextId(DB.KEYS.notices),
    title,
    content,
    category:   cat,
    author:     session.name,
    authorRole: session.role,
    date:       new Date().toISOString().split('T')[0],
    views:      0,
  };

  DB.push(DB.KEYS.notices, notice);
  allNotices = DB.get(DB.KEYS.notices).sort((a,b) => new Date(b.date) - new Date(a.date));
  Modal.close();
  loadNoticeStats();
  renderNotices(allNotices);
  Toast.success('Notice Posted', `"${title}" has been published successfully.`);
}

function editNotice(id) {
  const notice = DB.findById(DB.KEYS.notices, id);
  if (!notice) return;
  Modal.open(`
    <div class="form-group">
      <label>Notice Title</label>
      <input type="text" id="edit-notice-title" value="${notice.title}" />
    </div>
    <div class="form-group">
      <label>Category</label>
      <select id="edit-notice-cat">
        <option value="general" ${notice.category==='general'?'selected':''}>📌 General</option>
        <option value="info"    ${notice.category==='info'?'selected':''}>ℹ️ Info</option>
        <option value="important" ${notice.category==='important'?'selected':''}>⚠️ Important</option>
        <option value="urgent"  ${notice.category==='urgent'?'selected':''}>🔴 Urgent</option>
      </select>
    </div>
    <div class="form-group">
      <label>Content</label>
      <textarea id="edit-notice-content" rows="5">${notice.content}</textarea>
    </div>
    <div class="modal-footer">
      <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
      <button class="btn-primary" onclick="updateNotice(${id})">Update Notice</button>
    </div>
  `, '✏️ Edit Notice');
}

function updateNotice(id) {
  const title   = document.getElementById('edit-notice-title')?.value.trim();
  const content = document.getElementById('edit-notice-content')?.value.trim();
  const cat     = document.getElementById('edit-notice-cat')?.value;
  if (!title || !content) { Toast.warning('Required', 'Fill all fields.'); return; }
  DB.update(DB.KEYS.notices, id, { title, content, category: cat });
  allNotices = DB.get(DB.KEYS.notices).sort((a,b) => new Date(b.date) - new Date(a.date));
  Modal.close();
  renderNotices(allNotices);
  Toast.success('Updated', 'Notice updated successfully.');
}

function deleteNotice(id) {
  Modal.confirm('Delete this notice? This action cannot be undone.', () => {
    DB.remove(DB.KEYS.notices, id);
    allNotices = allNotices.filter(n => n.id !== id);
    loadNoticeStats();
    renderNotices(allNotices);
    Toast.success('Deleted', 'Notice removed successfully.');
  });
}
