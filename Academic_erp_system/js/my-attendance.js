/* ============================================
   AcademIQ ERP — My Attendance Page Logic
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
  const session = Auth.requireAuth('student');
  if (!session) return;

  Dashboard.session = session;
  Dashboard.init(session.role);
  buildSidebarNav();

  const student = DB.findById(DB.KEYS.students, session.studentId);
  if (!student) {
    Toast.error('Error', 'Student record not found.');
    return;
  }

  loadMyAttendance(student);
});

function buildSidebarNav() {
  const nav = document.getElementById('sidebar-nav');
  nav.innerHTML = `
    <div class="nav-section-label">Main</div>
    <a href="student-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
    <a href="my-profile.html" class="nav-item"><span class="nav-icon">👤</span><span class="nav-label">My Profile</span></a>
    <div class="nav-section-label">Academics</div>
    <a href="my-attendance.html" class="nav-item active"><span class="nav-icon">📋</span><span class="nav-label">My Attendance</span></a>
    <a href="my-marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">My Marks</span></a>
    <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
    <div class="nav-section-label">Communication</div>
    <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>
  `;
}

function loadMyAttendance(student) {
  const attendance = DB.getStudentAttendance(student.id);
  const totalSubjects = attendance.length;
  const totalPresent = attendance.reduce((sum, record) => sum + record.presentClasses, 0);
  const totalClasses = attendance.reduce((sum, record) => sum + record.totalClasses, 0);
  const average = totalClasses ? Math.round((totalPresent / totalClasses) * 100) : 0;
  const regular = attendance.filter(record => record.totalClasses ? (record.presentClasses / record.totalClasses) * 100 >= 75 : false).length;
  const low = totalSubjects - regular;

  document.getElementById('attendance-stats').innerHTML = `
    ${renderStatCard('🎓', totalSubjects, 'Subjects', '', '')}
    ${renderStatCard('✅', average + '%', 'Average Attendance', '', average >= 75 ? 'up' : 'down')}
    ${renderStatCard('🟢', regular, 'Regular Subjects', '', 'up')}
    ${renderStatCard('⚠️', low, 'Needs Attention', '', low > 0 ? 'down' : 'up')}
  `;

  const list = document.getElementById('attendance-list');
  if (!attendance.length) {
    list.innerHTML = '<p style="color:var(--text-muted);font-size:0.95rem">No attendance records available yet.</p>';
  } else {
    list.innerHTML = attendance.map(record => {
      const pct = record.totalClasses ? Math.round((record.presentClasses / record.totalClasses) * 100) : 0;
      const status = pct >= 75 ? 'Regular' : 'At Risk';
      const color = pct >= 85 ? 'var(--success)' : pct >= 75 ? 'var(--warning)' : 'var(--danger)';
      return `
        <div class="attendance-bar-row" style="margin-bottom:14px">
          <div style="display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:6px">
            <div style="font-weight:600">${record.subject}</div>
            <div style="font-size:0.82rem;color:${color};font-weight:700">${status}</div>
          </div>
          <div class="att-bar">
            <div class="att-fill" style="width:${pct}%;background:${color}"></div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:0.82rem;color:var(--text-muted)">
            <span>${record.presentClasses}/${record.totalClasses} classes present</span>
            <span>${pct}%</span>
          </div>
        </div>`;
    }).join('');
  }

  const tbody = document.getElementById('attendance-tbody');
  if (!attendance.length) {
    tbody.innerHTML = `<tr><td colspan="5"><div class="empty-state"><div class="empty-icon">📋</div><p>No attendance data found.</p></div></td></tr>`;
  } else {
    tbody.innerHTML = attendance.map(record => {
      const pct = record.totalClasses ? Math.round((record.presentClasses / record.totalClasses) * 100) : 0;
      const status = pct >= 75 ? 'Regular' : 'At Risk';
      return `
        <tr>
          <td>${record.subject}</td>
          <td>${record.presentClasses}</td>
          <td>${record.totalClasses}</td>
          <td>${pct}%</td>
          <td>${renderBadge(status, pct >= 75 ? 'success' : 'danger')}</td>
        </tr>`;
    }).join('');
  }
}
