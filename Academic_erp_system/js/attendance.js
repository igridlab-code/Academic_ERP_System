/* ============================================
   AcademIQ ERP — Attendance Module Logic
   ============================================ */

let attendanceType = 'student';
let currentUser = null;
let currentStaff = null;

document.addEventListener('DOMContentLoaded', () => {
  const session = Auth.getSession();
  if (!session) { window.location.href = '../index.html'; return; }
  if (session.role === 'student') { Auth._redirectToDashboard(session.role); return; }

  currentUser = session;
  currentStaff = session.role === 'staff' ? DB.findById(DB.KEYS.staff, session.staffId) : null;

  Dashboard.session = session;
  Dashboard.init(session.role);
  buildSidebarNav(session.role);
  attendanceType = document.getElementById('att-type-filter')?.value || 'student';
  handleAttendanceTypeChange();
});

function buildSidebarNav(role) {
  const nav = document.getElementById('sidebar-nav');
  const adminLinks = `
    <div class="nav-section-label">Main</div>
    <a href="admin-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
    <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
    <a href="staff.html" class="nav-item"><span class="nav-icon">👩‍🏫</span><span class="nav-label">Staff</span></a>
    <a href="registration.html" class="nav-item"><span class="nav-icon">📝</span><span class="nav-label">Registration</span></a>
    <div class="nav-section-label">Academics</div>
    <a href="attendance.html" class="nav-item active"><span class="nav-icon">📋</span><span class="nav-label">Attendance</span></a>
    <a href="marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">Marks</span></a>
    <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
    <div class="nav-section-label">Communication</div>
    <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`;
  const staffLinks = `
    <div class="nav-section-label">Main</div>
    <a href="staff-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
    <div class="nav-section-label">Academics</div>
    <a href="attendance.html" class="nav-item active"><span class="nav-icon">📋</span><span class="nav-label">Attendance</span></a>
    <a href="marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">Marks</span></a>
    <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
    <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
    <div class="nav-section-label">Communication</div>
    <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`;
  nav.innerHTML = role === 'admin' ? adminLinks : staffLinks;
}

function handleAttendanceTypeChange() {
  attendanceType = document.getElementById('att-type-filter')?.value || 'student';
  document.getElementById('att-overview-title').textContent = attendanceType === 'staff' ? 'Staff Attendance Report' : 'Student Attendance Report';
  document.getElementById('att-person-label').textContent = attendanceType === 'staff' ? 'Select Staff' : 'Select Student';
  document.getElementById('att-search-input').placeholder = attendanceType === 'staff' ? 'Search staff…' : 'Search student…';
  document.getElementById('tab-subject').textContent = attendanceType === 'staff' ? '📋 Staff Record' : '📚 By Subject';
  updateTableHeaders();
  configureDeptFilter();
  populatePersonSelect();
  loadAttStats();
  loadAttendanceTable();
  document.getElementById('person-select-att').value = '';
  document.getElementById('subject-att-content').innerHTML = '';
}

function configureDeptFilter() {
  const deptFilter = document.getElementById('att-dept-filter');
  if (!deptFilter) return;

  if (currentUser?.role === 'staff' && currentStaff) {
    deptFilter.innerHTML = `<option value="${currentStaff.department}">${currentStaff.department}</option>`;
    deptFilter.value = currentStaff.department;
    deptFilter.disabled = true;
  } else {
    deptFilter.disabled = false;
    deptFilter.innerHTML = `
      <option value="">All Departments</option>
      <option value="CSE">CSE</option>
      <option value="ECE">ECE</option>
      <option value="MBA">MBA</option>
      <option value="AIDS">AI &amp; DS</option>
      <option value="IT">IT</option>
      <option value="AGRI">AGRI</option>
      <option value="BME">BME</option>
    `;
  }
}

function updateTableHeaders() {
  const nameCol = document.getElementById('att-name-col');
  const idCol = document.getElementById('att-id-col');
  if (nameCol) {
    nameCol.textContent = attendanceType === 'staff' ? 'Staff' : 'Student';
  }
  if (idCol) {
    idCol.textContent = attendanceType === 'staff' ? 'Designation' : 'Roll No';
  }
}

function loadAttStats() {
  const records = getAttendanceRecords();
  const people = attendanceType === 'staff'
    ? currentUser?.role === 'staff' && currentStaff ? [currentStaff] : DB.get(DB.KEYS.staff)
    : currentUser?.role === 'staff' && currentStaff ? DB.getDepartmentStudents(currentStaff.department) : DB.get(DB.KEYS.students);

  let total = 0, present = 0;
  const personBuckets = {};
  records.forEach(a => {
    total += a.totalClasses;
    present += a.presentClasses;
    const key = attendanceType === 'staff' ? a.staffId : a.studentId;
    if (!personBuckets[key]) personBuckets[key] = { total: 0, present: 0 };
    personBuckets[key].total += a.totalClasses;
    personBuckets[key].present += a.presentClasses;
  });
  let high = 0, low = 0;
  Object.values(personBuckets).forEach(v => {
    const pct = v.total ? (v.present / v.total) * 100 : 0;
    if (pct >= 75) high++; else low++;
  });
  const avg = total ? Math.round((present / total) * 100) : 0;

  document.getElementById('att-stats').innerHTML = `
    ${renderStatCard(attendanceType === 'staff' ? '👩‍🏫' : '🎓', people.length, attendanceType === 'staff' ? (currentUser?.role === 'staff' ? 'My Record' : 'Total Staff') : (currentUser?.role === 'staff' ? 'Dept Students' : 'Total Students'), '', '')}
    ${renderStatCard('✅', avg + '%', 'Overall Avg Attendance', '', avg >= 75 ? 'up' : 'down')}
    ${renderStatCard('🟢', high, 'Regular (≥75%)', '', 'up')}
    ${renderStatCard('🔴', low, 'Irregular (<75%)', '', 'down')}
  `;
}

function getAttendanceRecords(dept = '') {
  let records = DB.get(DB.KEYS.attendance).filter(a => a.role === attendanceType);
  if (currentUser?.role === 'staff' && currentStaff) {
    if (attendanceType === 'staff') {
      return records.filter(a => a.staffId === currentStaff.id);
    }
    return records.filter(a => a.department === currentStaff.department);
  }
  if (dept) records = records.filter(a => a.department === dept);
  return records;
}

function loadAttendanceTable() {
  const dept = document.getElementById('att-dept-filter')?.value || '';
  const records = getAttendanceRecords(dept);
  const grouped = {};
  records.forEach(r => {
    const key = attendanceType === 'staff' ? r.staffId : r.studentId;
    if (!grouped[key]) grouped[key] = { record: r, totalPresent: 0, totalClasses: 0 };
    grouped[key].totalPresent += r.presentClasses;
    grouped[key].totalClasses += r.totalClasses;
  });

  const tbody = document.getElementById('att-tbody');
  const rows = Object.values(grouped);
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-icon">📋</div><p>No data available.</p></div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(group => {
    const r = group.record;
    const person = attendanceType === 'staff'
      ? DB.findById(DB.KEYS.staff, r.staffId)
      : DB.findById(DB.KEYS.students, r.studentId);
    const name = person?.name || 'Unknown';
    const idLabel = attendanceType === 'staff'
      ? person?.designation || 'Staff'
      : person?.rollNo || 'N/A';
    const subtitle = person?.email ? `<div style="font-size:0.72rem;color:var(--text-muted)">${person.email}</div>` : '';
    const pct = group.totalClasses ? Math.round((group.totalPresent / group.totalClasses) * 100) : 0;
    const type = pct >= 85 ? 'success' : pct >= 75 ? 'warning' : 'danger';
    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:10px">
            ${renderAvatar(name, 'sm')}
            <div>
              <div style="font-weight:600">${name}</div>
              ${subtitle}
            </div>
          </div>
        </td>
        <td><code style="color:var(--primary-light);font-size:0.82rem">${idLabel}</code></td>
        <td>${renderBadge(r.department, 'primary')}</td>
        <td style="font-weight:700;color:var(--success)">${group.totalPresent}</td>
        <td style="color:var(--text-secondary)">${group.totalClasses}</td>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            <div class="progress-bar" style="width:80px">
              <div class="progress-fill ${pct < 75 ? 'danger' : pct < 85 ? 'warning' : ''}" style="width:${pct}%"></div>
            </div>
            <strong style="color:var(--${type === 'success' ? 'success' : type === 'warning' ? 'warning' : 'danger'})">${pct}%</strong>
          </div>
        </td>
        <td>${renderBadge(pct >= 75 ? 'Regular' : 'Irregular', type)}</td>
      </tr>`;
  }).join('');
}

function filterAttTable(query) {
  const q = query.toLowerCase();
  document.querySelectorAll('#att-tbody tr').forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

function populatePersonSelect() {
  const sel = document.getElementById('person-select-att');
  sel.innerHTML = `<option value="">Choose a ${attendanceType === 'staff' ? 'staff' : 'student'}…</option>`;
  const people = attendanceType === 'staff'
    ? (currentUser?.role === 'staff' && currentStaff ? [currentStaff] : DB.get(DB.KEYS.staff))
    : (currentUser?.role === 'staff' && currentStaff ? DB.getDepartmentStudents(currentStaff.department) : DB.get(DB.KEYS.students));

  people.forEach(person => {
    const opt = document.createElement('option');
    opt.value = person.id;
    opt.textContent = attendanceType === 'staff'
      ? `${person.name} (${person.designation})`
      : `${person.name} (${person.rollNo})`;
    sel.appendChild(opt);
  });
}

function loadPersonSubjectAtt() {
  const selectedId = parseInt(document.getElementById('person-select-att').value);
  if (!selectedId) return;

  const att = attendanceType === 'staff'
    ? DB.getStaffAttendance(selectedId)
    : DB.getStudentAttendance(selectedId);
  const container = document.getElementById('subject-att-content');
  if (!att.length) {
    container.innerHTML = '<p style="color:var(--text-muted)">No attendance records found.</p>';
    return;
  }

  const title = attendanceType === 'staff' ? 'Attendance Summary' : 'Subject-wise Attendance';
  container.innerHTML = `
    <div class="section-block">
      <div class="section-block-header"><h3>${title}</h3></div>
      <div class="section-block-body">
        ${att.map(a => {
          const pct = a.totalClasses ? Math.round((a.presentClasses / a.totalClasses) * 100) : 0;
          const color = pct >= 85 ? 'var(--success)' : pct >= 75 ? 'var(--warning)' : 'var(--danger)';
          return `
            <div class="attendance-bar-row">
              <div class="att-label" style="width:160px">${a.subject}</div>
              <div style="font-size:0.75rem;color:var(--text-muted);width:80px">${a.presentClasses}/${a.totalClasses}</div>
              <div class="att-bar">
                <div class="att-fill" style="background:${color};width:${pct}%"></div>
              </div>
              <div class="att-pct" style="color:${color}">${pct}%</div>
              ${renderBadge(pct >= 75 ? 'OK' : 'LOW', pct >= 75 ? 'success' : 'danger')}
            </div>`;
        }).join('')}
      </div>
    </div>`;
}

function switchTab(tab) {
  document.getElementById('tab-content-overview').style.display = tab === 'overview' ? '' : 'none';
  document.getElementById('tab-content-subject').style.display  = tab === 'subject'  ? '' : 'none';
  document.getElementById('tab-overview').classList.toggle('active', tab === 'overview');
  document.getElementById('tab-subject').classList.toggle('active', tab === 'subject');
}

function openMarkAttendance() {
  const personType = attendanceType === 'staff' ? 'Staff' : 'Student';
  const subjects = attendanceType === 'staff'
    ? ['Attendance']
    : (currentUser?.role === 'staff' && currentStaff ? currentStaff.subjects : ['Data Structures', 'Algorithms', 'DBMS', 'Digital Electronics', 'Signals & Systems', 'Marketing', 'Finance', 'Web Technology', 'Python']);

  const deptOptions = currentUser?.role === 'staff' && currentStaff
    ? `<option value="${currentStaff.department}">${currentStaff.department}</option>`
    : `
        <option value="CSE">CSE</option>
        <option value="ECE">ECE</option>
        <option value="MBA">MBA</option>`;

  Modal.open(`
    <div class="form-grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">
      <div class="form-group" style="margin:0">
        <label>Subject</label>
        <select id="mark-subject">
          ${subjects.map(s => `<option value="${s}">${s}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" style="margin:0">
        <label>Date</label>
        <input type="date" id="mark-date" value="${new Date().toISOString().split('T')[0]}" />
      </div>
      <div class="form-group" style="margin:0;grid-column:1/-1">
        <label>Department</label>
        <select id="mark-dept" onchange="loadMarkAttendanceList()" ${currentUser?.role === 'staff' && currentStaff ? 'disabled' : ''}>
          ${deptOptions}
        </select>
      </div>
    </div>
    <div id="mark-student-list"></div>
    <div class="modal-footer">
      <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
      <button class="btn-primary" onclick="saveMarkedAttendance()">Save Attendance</button>
    </div>
  `, `📋 Mark ${personType} Attendance`);

  const markDate = document.getElementById('mark-date');
  if (markDate) {
    markDate.setAttribute('inputmode', 'numeric');
    markDate.setAttribute('placeholder', 'YYYY-MM-DD');
    markDate.addEventListener('blur', () => {
      const normalized = DB.normalizeDateValue(markDate.value);
      if (normalized) markDate.value = normalized;
    });
  }

  setTimeout(() => loadMarkAttendanceList(), 50);
}

function loadMarkAttendanceList() {
  const dept = document.getElementById('mark-dept')?.value || (currentUser?.role === 'staff' && currentStaff ? currentStaff.department : 'CSE');
  const people = attendanceType === 'staff'
    ? (currentUser?.role === 'staff' && currentStaff ? [currentStaff] : DB.get(DB.KEYS.staff).filter(p => p.department === dept))
    : (currentUser?.role === 'staff' && currentStaff ? DB.getDepartmentStudents(currentStaff.department) : DB.getDepartmentStudents(dept));
  const container = document.getElementById('mark-student-list');
  if (!container) return;
  container.innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:10px">
      <button class="btn-success btn-sm" type="button" onclick="markAllPresent()">✓ All Present</button>
      <button class="btn-danger btn-sm" type="button" onclick="markAllAbsent()">✗ All Absent</button>
    </div>
    <div style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:4px" id="att-student-checks">
      ${people.map(person => {
        const label = attendanceType === 'staff' ? `${person.name} (${person.designation})` : `${person.name} (${person.rollNo})`;
        return `
        <label style="display:flex;align-items:center;gap:12px;padding:8px 12px;background:var(--bg-input);border-radius:var(--radius-md);cursor:pointer;border:1px solid var(--border)">
          ${renderAvatar(person.name, 'sm')}
          <span style="flex:1;font-size:0.85rem;font-weight:500">${label}</span>
          <input type="checkbox" class="mark-att-check" data-id="${person.id}" checked style="width:16px;height:16px;accent-color:var(--primary)" />
        </label>`;
      }).join('')}
    </div>`;
}

window.markAllPresent = () => document.querySelectorAll('.mark-att-check').forEach(c => c.checked = true);
window.markAllAbsent  = () => document.querySelectorAll('.mark-att-check').forEach(c => c.checked = false);

function saveMarkedAttendance() {
  const subject = document.getElementById('mark-subject')?.value;
  const dateInput = document.getElementById('mark-date');
  const date    = DB.normalizeDateValue(dateInput?.value);
  if (!date) {
    Toast.error('Invalid Date', 'Please enter a valid date in YYYY-MM-DD or DD/MM/YYYY format.');
    return;
  }
  const checks  = document.querySelectorAll('.mark-att-check');
  let saved = 0;
  const key = attendanceType === 'staff' ? 'staffId' : 'studentId';

  checks.forEach(cb => {
    const personId = parseInt(cb.dataset.id);
    const status = cb.checked ? 'present' : 'absent';
    const existing = DB.get(DB.KEYS.attendance).find(a => a[key] === personId && a.subject === subject && a.role === attendanceType);
    if (existing) {
      existing.totalClasses++;
      if (status === 'present') existing.presentClasses++;
      existing.records.push({ day: existing.totalClasses, status, date });
      DB.update(DB.KEYS.attendance, existing.id, existing);
    } else {
      const newRecord = {
        id: DB.nextId(DB.KEYS.attendance),
        [key]: personId,
        subject,
        department: attendanceType === 'staff'
          ? DB.findById(DB.KEYS.staff, personId)?.department || ''
          : DB.findById(DB.KEYS.students, personId)?.department || '',
        totalClasses: 1,
        presentClasses: status === 'present' ? 1 : 0,
        records: [{ day: 1, status, date }],
        role: attendanceType,
      };
      DB.push(DB.KEYS.attendance, newRecord);
    }
    saved++;
  });
  Modal.close();
  Toast.success('Attendance Saved', `Marked attendance for ${saved} ${attendanceType === 'staff' ? 'staff' : 'students'}.`);
  loadAttStats();

  loadAttendanceTable();
}
