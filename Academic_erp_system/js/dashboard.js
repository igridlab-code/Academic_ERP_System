/* ============================================
   AcademIQ ERP — Shared Dashboard Utilities
   Include in every dashboard page
   ============================================ */

const Dashboard = {
  session: null,

  init(requiredRole) {
    this.session = Auth.requireAuth(requiredRole);
    if (!this.session) return false;
    this._setupSidebar();
    this._setupTopbar();
    this._startClock();
    return true;
  },

  _setupSidebar() {
    const sidebar = document.getElementById('sidebar');
    const mainContent = document.getElementById('main-content');
    const toggleBtn = document.getElementById('sidebar-toggle');
    const savedState = localStorage.getItem('aq_sidebar_collapsed') === 'true';

    if (savedState) {
      sidebar?.classList.add('collapsed');
      mainContent?.classList.add('sidebar-collapsed');
    }

    toggleBtn?.addEventListener('click', () => {
      const collapsed = sidebar.classList.toggle('collapsed');
      mainContent?.classList.toggle('sidebar-collapsed', collapsed);
      localStorage.setItem('aq_sidebar_collapsed', collapsed);
    });

    // Fill profile
    const session = this.session;
    const profileName = document.getElementById('sidebar-profile-name');
    const profileRole = document.getElementById('sidebar-profile-role');
    const profileAvatar = document.getElementById('sidebar-avatar');
    if (profileName) profileName.textContent = session.name;
    if (profileRole) profileRole.textContent = session.role.charAt(0).toUpperCase() + session.role.slice(1);
    if (profileAvatar) profileAvatar.textContent = getInitials(session.name);

    // Admin-only tools
    if (session.role === 'admin') {
      const nav = sidebar.querySelector('.sidebar-nav');
      if (nav && !nav.querySelector('a[href="recycle-bin.html"]')) {
        const recycleItem = document.createElement('a');
        recycleItem.href = 'recycle-bin.html';
        recycleItem.className = 'nav-item';
        recycleItem.innerHTML = '<span class="nav-icon">🗑️</span><span class="nav-label">Recycle Bin</span>';
        nav.appendChild(recycleItem);
      }
    }

    // Highlight active nav item
    const currentPage = window.location.pathname.split('/').pop();
    document.querySelectorAll('.nav-item').forEach(item => {
      const href = item.getAttribute('href') || '';
      if (href.includes(currentPage)) {
        item.classList.add('active');
      }
    });

    // Logout button
    document.getElementById('logout-btn')?.addEventListener('click', () => {
      Toast.success('Logged out', 'See you next time!');
      setTimeout(() => Auth.logout(), 800);
    });
  },

  _setupTopbar() {
    const session = this.session;
    const topbarName = document.getElementById('topbar-user-name');
    const topbarAvatar = document.getElementById('topbar-avatar');
    if (topbarName) topbarName.textContent = session.name;
    if (topbarAvatar) topbarAvatar.textContent = getInitials(session.name);
  },

  _startClock() {
    const el = document.getElementById('topbar-clock');
    if (!el) return;
    function tick() {
      el.textContent = new Date().toLocaleString('en-IN', {
        weekday: 'short', day: '2-digit', month: 'short',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
      });
    }
    tick();
    setInterval(tick, 1000);
  },
};

/* ============================================
   Modal Manager
   ============================================ */
const Modal = {
  open(contentHTML, title = '') {
    this.close(); // close any existing
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'global-modal';
    overlay.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <h3>${title}</h3>
          <button class="modal-close" onclick="Modal.close()">×</button>
        </div>
        <div class="modal-body">${contentHTML}</div>
      </div>
    `;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.close();
    });
    document.body.appendChild(overlay);
  },

  close() {
    const m = document.getElementById('global-modal');
    if (m) {
      m.style.animation = 'fadeIn 0.15s ease reverse';
      setTimeout(() => m.remove(), 150);
    }
  },

  confirm(message, onConfirm) {
    this.open(`
      <p style="color:var(--text-secondary);margin-bottom:var(--spacing-lg)">${message}</p>
      <div class="modal-footer">
        <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn-danger" id="confirm-yes">Confirm</button>
      </div>
    `, '⚠️ Confirm Action');
    document.getElementById('confirm-yes')?.addEventListener('click', () => {
      Modal.close();
      onConfirm();
    });
  },
};

/* ============================================
   Shared Components
   ============================================ */
function renderStatCard(icon, value, label, change, changeDir = 'up', gradient = '') {
  return `
    <div class="stat-card" ${gradient ? `style="--card-gradient:${gradient}"` : ''}>
      <span class="stat-icon">${icon}</span>
      <div class="stat-value">${value}</div>
      <div class="stat-label">${label}</div>
      ${change ? `<div class="stat-change ${changeDir}">
        ${changeDir === 'up' ? '↑' : '↓'} ${change}
      </div>` : ''}
    </div>`;
}

function renderAvatar(name, size = '') {
  return `<div class="avatar ${size ? 'avatar-' + size : ''}">${getInitials(name)}</div>`;
}

function renderBadge(text, type = 'primary') {
  return `<span class="badge badge-${type}">${text}</span>`;
}

function renderAttPill(pct) {
  const type = pct >= 85 ? 'success' : pct >= 75 ? 'warning' : 'danger';
  return `<span class="badge badge-${type}">${pct}%</span>`;
}

function animateNumber(el, target, duration = 1200) {
  if (!el) return;
  let start = 0;
  const step = target / (duration / 16);
  const timer = setInterval(() => {
    start = Math.min(start + step, target);
    el.textContent = Math.round(start).toLocaleString();
    if (start >= target) clearInterval(timer);
  }, 16);
}

function animateProgressBars() {
  document.querySelectorAll('.progress-fill[data-width]').forEach(bar => {
    setTimeout(() => {
      bar.style.width = bar.dataset.width + '%';
    }, 200);
  });
}

// Table search filter
function filterTable(tableId, query) {
  const table = document.getElementById(tableId);
  if (!table) return;
  const rows = table.querySelectorAll('tbody tr');
  const q = query.toLowerCase();
  rows.forEach(row => {
    const text = row.textContent.toLowerCase();
    row.style.display = text.includes(q) ? '' : 'none';
  });
}
