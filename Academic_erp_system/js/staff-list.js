/* ============================================
   AcademIQ ERP — Admin Staff List Logic
   ============================================ */

let allStaff = [];

document.addEventListener('DOMContentLoaded', () => {
  if (!Dashboard.init('admin')) return;
  const session = Dashboard.session;

  loadStaffPage();
});

function loadStaffPage() {
  renderStaffLoading();
  try {
    allStaff = Array.isArray(DB.get(DB.KEYS.staff)) ? DB.get(DB.KEYS.staff) : [];
    if (!allStaff.length) {
      console.warn('[AcademIQ] No staff records found in database. Restoring staff seed data.');
      if (typeof DB._ensureStaff === 'function') DB._ensureStaff();
      allStaff = Array.isArray(DB.get(DB.KEYS.staff)) ? DB.get(DB.KEYS.staff) : [];
      if (!allStaff.length) {
        console.warn('[AcademIQ] Staff directory is still empty after seed restoration.');
      }
    }
    populateDepartmentFilter();
    renderStaffStats();
    renderStaffTable(allStaff);
    setupFacultyStatusRefresh();
    setupStaffStorageSync();
  } catch (error) {
    renderStaffError(error);
  }
}

function setupFacultyStatusRefresh() {
  setInterval(() => {
    allStaff = DB.get(DB.KEYS.staff) || [];
    renderStaffStats();
    filterStaff();
  }, 60000);
}

function setupStaffStorageSync() {
  window.addEventListener('storage', (event) => {
    if (event.key !== DB.KEYS.staff) return;
    allStaff = DB.get(DB.KEYS.staff);
    renderStaffStats();
    filterStaff();
    if (typeof loadFacultyTimetableOverview === 'function') {
      loadFacultyTimetableOverview();
    }
  });
}

function populateDepartmentFilter() {
  const departments = DB.get(DB.KEYS.departments).slice().sort((a, b) => a.name.localeCompare(b.name));
  const deptSelect = document.getElementById('staff-dept-filter');
  if (!deptSelect) return;
  const existing = Array.from(deptSelect.options).map(o => o.value);
  departments.forEach(d => {
    if (!existing.includes(d.code)) {
      const opt = document.createElement('option');
      opt.value = d.code;
      opt.textContent = d.name;
      deptSelect.appendChild(opt);
    }
  });
}

function renderStaffStats() {
  const activeCount = allStaff.filter(s => s.status !== 'inactive').length;
  const deptCount = new Set(allStaff.map(s => s.department)).size;
  const subjectCount = allStaff.reduce((sum, s) => sum + (s.subjects?.length || 0), 0);
  document.getElementById('staff-page-stats').innerHTML = `
    ${renderStatCard('👩‍🏫', allStaff.length, 'Total Faculty', '', '')}
    ${renderStatCard('🏛️', deptCount, 'Departments', '', '')}
    ${renderStatCard('📚', subjectCount, 'Subjects Covered', '', '')}
    ${renderStatCard('✅', activeCount, 'Active Faculty', '', 'up')}
  `;
}

function renderStaffTable(data) {
  const tbody = document.getElementById('staff-tbody');
  const count = Array.isArray(data) ? data.length : 0;
  document.getElementById('staff-count').textContent = `(${count})`;
  if (!Array.isArray(data) || !data.length) {
    tbody.innerHTML = `<tr><td colspan="10"><div class="empty-state"><div class="empty-icon">👩‍🏫</div><h3>No faculty records found</h3><p>Try changing the search terms or department.</p></div></td></tr>`;
    return;
  }

  const sorted = [...data].sort((a, b) => {
    const da = a.department || '';
    const db = b.department || '';
    if (da < db) return -1;
    if (da > db) return 1;
    return a.name.localeCompare(b.name);
  });

  let currentDept = '';
  const rows = sorted.map(member => {
    const statusInfo = DB.getFacultyStatusInfo(member);
    const deptLabel = member.department || 'Unassigned';
    const groupRow = deptLabel !== currentDept ? `<tr class="department-group-row"><td colspan="10">${deptLabel}</td></tr>` : '';
    currentDept = deptLabel;

    return `${groupRow}
      <tr>
        <td>${member.id || '—'}</td>
        <td>${deptLabel}</td>
        <td>
          <div style="display:flex;align-items:center;gap:10px">
            ${renderAvatar(member.name, 'sm')}
            <div>
              <div style="font-weight:600">${member.name}</div>
            </div>
          </div>
        </td>
        <td>${member.designation || '—'}</td>
        <td>${member.subjects?.join(', ') || 'N/A'}</td>
        <td>${member.email || '—'}</td>
        <td>${member.phone || '—'}</td>
        <td>${renderBadge(statusInfo.label, statusInfo.badge)}</td>
        <td>${statusInfo.lastUpdatedText || 'Never'}</td>
        <td>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-secondary btn-sm" onclick="viewFaculty(${member.id})">View</button>
            <button class="btn-danger btn-sm" onclick="deleteStaff(${member.id})" title="Delete staff profile">Delete Profile</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  tbody.innerHTML = rows;
}

function filterStaff() {
  const query = document.getElementById('staff-search')?.value.trim().toLowerCase() || '';
  const dept = document.getElementById('staff-dept-filter')?.value || '';
  const statusFilter = document.getElementById('staff-status-filter')?.value || '';

  const filtered = (Array.isArray(allStaff) ? allStaff : []).filter(member => {
    const matchesDept = !dept || member.department === dept;
    const searchable = `${member.id || ''} ${member.name} ${member.designation} ${member.subjects?.join(' ')} ${member.email} ${member.phone}`.toLowerCase();
    const matchesQuery = !query || searchable.includes(query);
    const statusInfo = DB.getFacultyStatusInfo(member);
    const matchesStatus = !statusFilter || statusInfo.type === statusFilter;
    return matchesDept && matchesQuery && matchesStatus;
  });

  renderStaffTable(filtered);
}


function renderStaffLoading() {
  const tbody = document.getElementById('staff-tbody');
  const countLabel = document.getElementById('staff-count');
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center" style="padding:24px;color:var(--text-muted)">Loading faculty records…</td></tr>`;
  }
  if (countLabel) countLabel.textContent = '(Loading...)';
}

function renderStaffError(error) {
  const tbody = document.getElementById('staff-tbody');
  const countLabel = document.getElementById('staff-count');
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="10"><div class="empty-state"><div class="empty-icon">⚠️</div><h3>Error loading faculty</h3><p>${error?.message || 'Please refresh the page or check the data source.'}</p></div></td></tr>`;
  }
  if (countLabel) countLabel.textContent = '(Error)';
  console.error('[AcademIQ] Staff load error:', error);
}

function openFacultyStatusModal(id) {
  const member = DB.findById(DB.KEYS.staff, id);
  if (!member) return;
  const statusInfo = DB.getFacultyStatusInfo(member);

  const content = `
    <form id="faculty-status-form" class="form-grid" style="display:grid;gap:16px;">
      <div class="form-group full-width">
        <label for="faculty-status-type">Status Type</label>
        <select id="faculty-status-type" class="input-field" style="width:100%;padding:10px 12px;border-radius:var(--radius-md);border:1px solid var(--border);background:var(--bg-input)">
          <option value="class" ${statusInfo.type === 'class' ? 'selected' : ''}>Taking Class</option>
          <option value="free" ${statusInfo.type === 'free' ? 'selected' : ''}>Free / Available</option>
          <option value="absent" ${statusInfo.type === 'absent' ? 'selected' : ''}>Absent / Unavailable</option>
          <option value="meeting" ${statusInfo.type === 'meeting' ? 'selected' : ''}>Meeting</option>
          <option value="admin_duty" ${statusInfo.type === 'admin_duty' ? 'selected' : ''}>Admin Duty</option>
          <option value="paper_work" ${statusInfo.type === 'paper_work' ? 'selected' : ''}>Paper Valuation / Correction</option>
          <option value="research" ${statusInfo.type === 'research' ? 'selected' : ''}>Research Work</option>
          <option value="other" ${statusInfo.type === 'other' ? 'selected' : ''}>Other Official Activity</option>
        </select>
      </div>
      <div class="form-group full-width">
        <label for="faculty-status-note">Activity Note</label>
        <input id="faculty-status-note" type="text" class="input-field" value="${member.currentActivityNote || ''}" placeholder="Add a short note" />
      </div>
      <div class="form-group full-width">
        <label>Last Updated</label>
        <div style="color:var(--text-muted);font-size:0.95rem">${statusInfo.lastUpdatedText}</div>
      </div>
      <div class="modal-footer" style="padding:0;display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="submit" class="btn-primary">Save Status</button>
      </div>
    </form>
  `;

  Modal.open(content, `Faculty Status (Read-only)`);
}

function deleteStaff(id) {
  const member = DB.findById(DB.KEYS.staff, id);
  if (!member) return;
  Modal.confirm(`Delete staff profile for <strong>${member.name}</strong>? This will remove their account and attendance record.`, () => {
    DB.deleteStaff(member.id);
    allStaff = DB.get(DB.KEYS.staff);
    renderStaffStats();
    filterStaff();
    Toast.success('Deleted', `${member.name} has been removed.`);
  });
}

function viewFaculty(id) {
  const member = DB.findById(DB.KEYS.staff, id);
  if (!member) return;
  const department = DB.findDepartmentByCode ? DB.findDepartmentByCode(member.department) : DB.get(DB.KEYS.departments).find(dep => dep.code === member.department) || {};
  const content = `
    <div style="display:flex;align-items:center;gap:18px;margin-bottom:20px;">
      ${renderAvatar(member.name, 'lg')}
      <div>
        <h3 style="margin:0">${member.name}</h3>
        <p style="margin:6px 0 0;color:var(--text-muted)">${member.designation} • ${department.name || member.department}</p>
      </div>
    </div>
    <div class="profile-detail-item"><div class="profile-detail-label">Staff ID</div><div class="profile-detail-value">${member.id || '—'}</div></div>
    <div class="profile-detail-item"><div class="profile-detail-label">Department</div><div class="profile-detail-value">${department.name || member.department}</div></div>
    <div class="profile-detail-item"><div class="profile-detail-label">Designation</div><div class="profile-detail-value">${member.designation || '—'}</div></div>
    <div class="profile-detail-item"><div class="profile-detail-label">Subjects</div><div class="profile-detail-value">${member.subjects?.join(', ') || 'N/A'}</div></div>
    <div class="profile-detail-item"><div class="profile-detail-label">Email</div><div class="profile-detail-value">${member.email || '—'}</div></div>
    <div class="profile-detail-item"><div class="profile-detail-label">Phone</div><div class="profile-detail-value">${member.phone || '—'}</div></div>
    <div class="profile-detail-item"><div class="profile-detail-label">Joined On</div><div class="profile-detail-value">${formatDate(member.joinDate)}</div></div>
    <div class="profile-detail-item"><div class="profile-detail-label">Qualification</div><div class="profile-detail-value">${member.qualification || '—'}</div></div>
    <div class="profile-detail-item"><div class="profile-detail-label">Status</div><div class="profile-detail-value">${renderBadge(member.status || 'active', member.status === 'active' ? 'success' : 'danger')}</div></div>
  `;

  Modal.open(content, 'Faculty Details');
}
