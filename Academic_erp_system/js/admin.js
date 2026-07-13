/* ============================================
   AcademIQ ERP — Admin Dashboard Logic
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
  if (!Dashboard.init('admin')) return;
  const session = Dashboard.session;

  // Greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  document.getElementById('greeting-time').textContent = greeting;
  document.getElementById('admin-name').textContent = session.name;

  loadStats();
  loadRecentStudents();
  loadDeptOverview();
  loadFacultyManagement();
  loadFacultyAvailability();
  populateAdminTimetableSelect();
  loadAdminTimetableSnapshot();
  loadLatestNotices();
});

function loadStats() {
  const students  = DB.get(DB.KEYS.students);
  const staff     = DB.get(DB.KEYS.staff);
  const deps      = DB.get(DB.KEYS.departments);
  const notices   = DB.get(DB.KEYS.notices);
  const attendance = DB.get(DB.KEYS.attendance);

  // Calculate avg attendance
  let totalPresent = 0, totalClasses = 0;
  attendance.forEach(a => { totalPresent += a.presentClasses; totalClasses += a.totalClasses; });
  const avgAtt = totalClasses ? Math.round((totalPresent / totalClasses) * 100) : 0;

  const statsGrid = document.getElementById('stats-grid');
  statsGrid.innerHTML = `
    ${renderStatCard('🎓', students.length, 'Total Students', '+2 this month', 'up')}
    ${renderStatCard('👩‍🏫', staff.length, 'Staff Members', 'All active', 'up')}
    ${renderStatCard('🏛️', deps.length, 'Departments', '', '')}
    ${renderStatCard('📊', avgAtt + '%', 'Avg Attendance', avgAtt >= 75 ? 'On track' : 'Needs attention', avgAtt >= 75 ? 'up' : 'down')}
  `;

  // Animate numbers
  statsGrid.querySelectorAll('.stat-value').forEach(el => {
    const raw = el.textContent;
    const num = parseInt(raw.replace(/\D/g, ''));
    if (!isNaN(num)) {
      const suffix = raw.replace(/[\d]/g, '');
      el.textContent = '0' + suffix;
      let start = 0;
      const step = num / 40;
      const timer = setInterval(() => {
        start = Math.min(start + step, num);
        el.textContent = Math.round(start) + suffix;
        if (start >= num) clearInterval(timer);
      }, 20);
    }
  });
}

function loadRecentStudents() {
  const students = DB.get(DB.KEYS.students).slice(-6).reverse();
  const tbody = document.getElementById('recent-students-body');
  if (!students.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center" style="padding:20px;color:var(--text-muted)">No students registered yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = students.map(s => `
    <tr>
      <td>
        <div style="display:flex;align-items:center;gap:10px">
          ${renderAvatar(s.name, 'sm')}
          <div>
            <div style="font-weight:600">${s.name}</div>
            <div style="font-size:0.72rem;color:var(--text-muted)">${s.email}</div>
          </div>
        </div>
      </td>
      <td><code style="font-size:0.8rem;color:var(--primary-light)">${s.rollNo}</code></td>
      <td>${renderBadge(s.department, 'primary')}</td>
      <td><span style="color:var(--text-secondary)">Year ${s.year}</span></td>
      <td>${renderBadge(s.status, s.status === 'active' ? 'success' : 'danger')}</td>
    </tr>
  `).join('');
}

function loadDeptOverview() {
  const deps = DB.get(DB.KEYS.departments);
  const students = DB.get(DB.KEYS.students);
  const container = document.getElementById('dept-overview');

  const deptCounts = {};
  students.forEach(s => { deptCounts[s.department] = (deptCounts[s.department] || 0) + 1; });
  const max = Math.max(...Object.values(deptCounts), 1);

  container.innerHTML = deps.map(d => {
    const count = deptCounts[d.code] || 0;
    const pct = Math.round((count / max) * 100);
    return `
      <div class="attendance-bar-row">
        <div class="att-label">${d.code}</div>
        <div class="att-bar">
          <div class="att-fill" style="background:${d.color};width:0%" data-width="${pct}"></div>
        </div>
        <div class="att-pct" style="color:${d.color}">${count}</div>
      </div>`;
  }).join('');

  setTimeout(() => animateProgressBars(), 300);
}

function loadFacultyManagement() {
  const staff = DB.get(DB.KEYS.staff);
  const departments = DB.get(DB.KEYS.departments);
  const deptFilter = document.getElementById('faculty-dept-filter');
  const searchTerm = document.getElementById('faculty-search')?.value.trim().toLowerCase() || '';
  const container = document.getElementById('faculty-management');

  if (deptFilter.options.length <= 1) {
    const defaultOption = deptFilter.querySelector('option[value=""]');
    departments.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.code;
      opt.textContent = d.name;
      deptFilter.appendChild(opt);
    });
    if (!defaultOption) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'All Departments';
      deptFilter.insertBefore(opt, deptFilter.firstChild);
    }
  }

  const filtered = staff.filter(member => {
    const matchesDept = !deptFilter.value || member.department === deptFilter.value;
    const searchable = `${member.name} ${member.designation} ${member.subjects?.join(' ')} ${member.email} ${member.phone}`.toLowerCase();
    const matchesSearch = !searchTerm || searchable.includes(searchTerm);
    return matchesDept && matchesSearch;
  });

  const grouped = filtered.reduce((acc, member) => {
    const dept = member.department || 'Unknown';
    if (!acc[dept]) acc[dept] = [];
    acc[dept].push(member);
    return acc;
  }, {});

  const deptKeys = Object.keys(grouped).sort();
  if (!deptKeys.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">👩‍🏫</div><p>No faculty members match your filters.</p></div>`;
    return;
  }

  const info = getCurrentTimetableInfo();
  container.innerHTML = deptKeys.map(dept => {
    const deptInfo = departments.find(d => d.code === dept) || { name: dept, color: 'var(--primary)' };
    const rows = grouped[dept].map(member => {
      const isActive = member.status !== 'inactive';
      const realtime = getFacultyRealtimeStatus(member, info);
      return `
        <tr>
          <td>${member.name}</td>
          <td>${member.designation}</td>
          <td>${member.subjects?.join(', ') || 'N/A'}</td>
          <td>${member.email}</td>
          <td>${member.phone}</td>
          <td>${renderBadge(realtime.state, realtime.badge)}</td>
          <td>${renderBadge(isActive ? 'Active' : 'Inactive', isActive ? 'success' : 'danger')}</td>
          <td>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn-secondary btn-sm" onclick="openFacultyEdit(${member.id})">Edit</button>
              <button class="btn-danger btn-sm" onclick="deleteFaculty(${member.id})" title="Delete staff profile">Delete</button>
            </div>
          </td>
        </tr>`;
    }).join('');

    return `
      <div class="faculty-department-block">
        <div class="faculty-department-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <h4 style="margin:0">${deptInfo.name}</h4>
            <div style="font-size:0.85rem;color:var(--text-muted)">Department code: ${dept}</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <span class="badge badge-primary" style="background:${deptInfo.color};color:#fff">${grouped[dept].length} faculty</span>
          </div>
        </div>
        <div class="table-wrapper">
          <table class="faculty-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Designation</th>
                <th>Subjects</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Current Status</th>
                <th>Visibility</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  }).join('');
}

function loadLatestNotices() {
  const notices = DB.get(DB.KEYS.notices).slice(0, 3);
  const container = document.getElementById('latest-notices');
  const catMap = { urgent: 'danger', important: 'warning', info: 'info', general: 'teal' };

  container.innerHTML = notices.map(n => `
    <div style="display:flex;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px solid var(--border)">
      <div style="width:8px;height:8px;border-radius:50%;background:${n.category === 'urgent' ? 'var(--danger)' : n.category === 'important' ? 'var(--warning)' : 'var(--info)'};margin-top:5px;flex-shrink:0"></div>
      <div style="flex:1">
        <div style="font-size:0.85rem;font-weight:600;color:var(--text-primary);line-height:1.3">${n.title}</div>
        <div style="font-size:0.72rem;color:var(--text-muted);margin-top:3px">${formatDate(n.date)}</div>
      </div>
      ${renderBadge(n.category, catMap[n.category] || 'primary')}
    </div>
  `).join('');
}

function loadFacultyAvailability() {
  const staff = DB.get(DB.KEYS.staff);
  const departments = DB.get(DB.KEYS.departments);
  const info = getCurrentTimetableInfo();
  const today = info.today;

  const container = document.getElementById('faculty-availability');
  if (!container) return;

  if (today === 'Saturday' || today === 'Sunday' || !info.currentSlot) {
    container.innerHTML = `
      <div class="grid-3">
        ${departments.map(dept => {
          const members = staff.filter(m => m.department === dept.code);
          return `
            <div class="availability-card glass-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                <div>
                  <div style="font-size:0.9rem;font-weight:700;color:var(--text-primary)">${dept.name}</div>
                  <div style="font-size:0.8rem;color:var(--text-muted);margin-top:6px">No live classes today.</div>
                </div>
                <span class="badge badge-info">${members.length} faculty</span>
              </div>
              <div style="margin-top:18px;color:var(--text-secondary)">Weekend or no current slot available.</div>
            </div>`;
        }).join('')}
      </div>`;
    return;
  }

  const currentSubject = getCurrentTimetableSubject(info.currentSlot, today);
  const departmentStatus = departments.map(dept => {
    const members = staff.filter(m => m.department === dept.code);
    const teaching = members.filter(m => getFacultyRealtimeStatus(m, info).badge === 'success').length;
    const onBreak = members.filter(m => getFacultyRealtimeStatus(m, info).badge === 'warning').length;
    const available = Math.max(members.length - teaching - onBreak, 0);
    return `
      <div class="availability-card glass-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <div style="font-size:0.9rem;font-weight:700;color:var(--text-primary)">${dept.name}</div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-top:6px">${members.length} faculty members</div>
          </div>
          <span class="badge badge-primary">${dept.code}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:18px">
          <div class="info-pill"><strong>${teaching}</strong><span>Teaching</span></div>
          <div class="info-pill"><strong>${available}</strong><span>Available</span></div>
          <div class="info-pill"><strong>${onBreak}</strong><span>Break/Lunch</span></div>
        </div>
        <div style="margin-top:16px;font-size:0.78rem;color:var(--text-muted)">Current slot: <strong>${info.currentSlot}</strong> • <strong>${currentSubject || 'No class'}</strong></div>
      </div>`;
  }).join('');

  container.innerHTML = `<div class="grid-3">${departmentStatus}</div>`;
}

function populateAdminTimetableSelect() {
  const departments = DB.get(DB.KEYS.departments);
  const select = document.getElementById('admin-tt-dept-select');
  if (!select) return;
  const existing = Array.from(select.options).map(o => o.value);
  departments.forEach(dept => {
    if (!existing.includes(dept.code)) {
      const opt = document.createElement('option');
      opt.value = dept.code;
      opt.textContent = dept.name;
      select.appendChild(opt);
    }
  });
  if (!select.value) select.value = departments[0]?.code || '';
}

function loadAdminTimetableSnapshot() {
  const dept = document.getElementById('admin-tt-dept-select')?.value;
  const snapshot = document.getElementById('admin-timetable-snapshot');
  if (!snapshot) return;
  if (!dept) {
    snapshot.innerHTML = `<div class="empty-state"><p>Select a department to view today\'s timetable.</p></div>`;
    return;
  }

  const tt = DB.getObj(DB.KEYS.timetable);
  const deptTT = tt.departments?.[dept] || {};
  const days = tt.days || ['Monday','Tuesday','Wednesday','Thursday','Friday'];
  const info = getCurrentTimetableInfo();
  const today = info.today;
  const currentSlot = info.currentSlot;

  if (today === 'Saturday' || today === 'Sunday') {
    snapshot.innerHTML = `<div class="empty-state"><div class="empty-icon">🎉</div><p>No timetable available for weekends.</p></div>`;
    return;
  }

  const rows = (tt.times || []).map(time => {
    const defaultBreak = DB.getFixedBreakTypeForTime(time);
    const cell = deptTT[time]?.[today] || defaultBreak || '—';
    const isBreakSlot = DB.isBreakSlot(cell);
    const teacher = findStaffForSubject(dept, cell);
    const isActive = currentSlot === time;
    const displayCell = isBreakSlot ? DB.getBreakLabel(cell) : cell;
    return `
      <tr style="${isActive ? 'background:rgba(108,99,255,0.08);border-left:3px solid var(--primary);' : ''}">
        <td style="padding:10px 12px;white-space:nowrap">${time}</td>
        <td style="padding:10px 12px;font-weight:600;color:${isBreakSlot ? 'var(--warning)' : 'var(--text-primary)'}">${displayCell}</td>
        <td style="padding:10px 12px;color:var(--text-muted)">${teacher ? teacher.name : isBreakSlot ? '—' : 'TBD'}</td>
      </tr>`;
  }).join('');

  snapshot.innerHTML = `
    <div class="table-wrapper">
      <table class="faculty-table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Subject</th>
            <th>Assigned Faculty</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function getCurrentTimetableInfo() {
  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const today = days[new Date().getDay()];
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const tt = DB.getObj(DB.KEYS.timetable);
  const times = tt.times || [];
  let currentSlot = null;

  times.forEach(([start, end]) => {});
  for (const time of times) {
    const [start, end] = time.split('-').map(part => {
      const [h, m] = part.split(':').map(Number);
      return h * 60 + m;
    });
    if (nowMinutes >= start && nowMinutes < end) {
      currentSlot = time;
      break;
    }
  }

  return { today, currentSlot };
}

function getCurrentTimetableSubject(slot, day) {
  if (!slot || !day) return null;
  const tt = DB.getObj(DB.KEYS.timetable);
  const departments = DB.get(DB.KEYS.departments);
  const defaultBreak = DB.getFixedBreakTypeForTime(slot);
  for (const dept of departments) {
    const subject = tt.departments?.[dept.code]?.[slot]?.[day] || defaultBreak;
    if (subject && !DB.isBreakSlot(subject)) {
      return subject;
    }
  }
  return null;
}

function getFacultyRealtimeStatus(member, info) {
  if (!member || !info) return { badge: 'secondary', state: 'Unknown' };
  const today = info.today;
  const slot = info.currentSlot;
  if (today === 'Saturday' || today === 'Sunday' || !slot) {
    return { badge: 'info', state: 'Free Period' };
  }
  const tt = DB.getObj(DB.KEYS.timetable);
  const subject = tt.departments?.[member.department]?.[slot]?.[today];
  if (!subject) return { badge: 'info', state: 'No Class' };
  if (DB.isBreakSlot(subject)) {
    return { badge: 'warning', state: DB.getBreakLabel(subject) };
  }
  const teaching = member.subjects?.includes(subject);
  if (teaching) {
    return { badge: 'success', state: `Teaching ${subject}` };
  }
  return { badge: 'primary', state: `Available` };
}

function findStaffForSubject(dept, subject) {
  if (!subject || DB.isBreakSlot(subject) || subject === '—') return null;
  const staff = DB.get(DB.KEYS.staff).filter(s => s.department === dept && s.subjects?.includes(subject));
  return staff[0] || null;
}

function deleteFaculty(id) {
  const member = DB.findById(DB.KEYS.staff, id);
  if (!member) return;
  Modal.confirm(`Delete staff profile for <strong>${member.name}</strong>? This will remove their account and related records.`, () => {
    DB.deleteStaff(member.id);
    loadFacultyManagement();
    loadFacultyAvailability();
    Toast.success('Deleted', `${member.name} has been removed.`);
  });
}

function openFacultyEdit(id) {
  const member = DB.findById(DB.KEYS.staff, id);
  if (!member) return;
  const departments = DB.get(DB.KEYS.departments);
  const deptOptions = departments.map(dept => `<option value="${dept.code}" ${member.department === dept.code ? 'selected' : ''}>${dept.name}</option>`).join('');
  const status = member.status || 'active';

  const content = `
    <div style="display:grid;gap:14px;font-size:0.9rem">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label>Full Name<input id="edit-faculty-name" value="${member.name || ''}" class="input-field" /></label>
        <label>Email Address<input id="edit-faculty-email" value="${member.email || ''}" class="input-field" type="email" /></label>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label>Phone<input id="edit-faculty-phone" value="${member.phone || ''}" class="input-field" /></label>
        <label>Department<select id="edit-faculty-dept" class="input-field">${deptOptions}</select></label>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label>Designation<input id="edit-faculty-designation" value="${member.designation || ''}" class="input-field" /></label>
        <label>Qualification<input id="edit-faculty-qualification" value="${member.qualification || ''}" class="input-field" /></label>
      </div>
      <label>Assigned Subjects<input id="edit-faculty-subjects" value="${(member.subjects || []).join(', ')}" class="input-field" placeholder="Separate with commas" /></label>
      <label>Status<select id="edit-faculty-status" class="input-field">
          <option value="active" ${status === 'active' ? 'selected' : ''}>Active</option>
          <option value="inactive" ${status === 'inactive' ? 'selected' : ''}>Inactive</option>
        </select>
      </label>
    </div>
    <div class="modal-footer">
      <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
      <button class="btn-primary" onclick="saveFacultyEdit(${id})">Save Changes</button>
    </div>
  `;

  Modal.open(content, 'Edit Faculty Member');
}

function saveFacultyEdit(id) {
  const member = DB.findById(DB.KEYS.staff, id);
  if (!member) return;

  const name = document.getElementById('edit-faculty-name')?.value.trim() || member.name;
  const email = document.getElementById('edit-faculty-email')?.value.trim() || member.email;
  const phone = document.getElementById('edit-faculty-phone')?.value.trim() || member.phone;
  const subjectText = document.getElementById('edit-faculty-subjects')?.value || '';
  const statusValue = document.getElementById('edit-faculty-status')?.value || member.status || 'active';

  if (!name) {
    Toast.error('Validation', 'Faculty name cannot be empty.');
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    Toast.error('Validation', 'Please enter a valid email address.');
    return;
  }
  if (!phone || !/^\d{10}$/.test(phone)) {
    Toast.error('Validation', 'Phone number must be 10 digits.');
    return;
  }

  const otherUsers = DB.get(DB.KEYS.users).filter(u => u.role === 'staff' && u.staffId !== member.id);
  if (otherUsers.some(u => u.email === email)) {
    Toast.error('Validation', 'Another staff member already uses this email.');
    return;
  }

  const updated = {
    name,
    email,
    phone,
    department: document.getElementById('edit-faculty-dept')?.value || member.department,
    designation: document.getElementById('edit-faculty-designation')?.value.trim() || member.designation,
    qualification: document.getElementById('edit-faculty-qualification')?.value.trim() || member.qualification,
    subjects: subjectText.split(',').map(s => s.trim()).filter(Boolean),
    status: statusValue,
  };

  DB.update(DB.KEYS.staff, id, updated);
  const userRecords = DB.get(DB.KEYS.users);
  const staffUser = userRecords.find(u => u.role === 'staff' && u.staffId === id);
  if (staffUser) {
    DB.update(DB.KEYS.users, staffUser.id, {
      name: updated.name,
      email: updated.email,
    });
  }
  Modal.close();
  loadFacultyManagement();
  loadFacultyAvailability();
  loadAdminTimetableSnapshot();
  Toast.success('Faculty Updated', `${updated.name} details have been saved.`);
}
