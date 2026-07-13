/* ============================================
   AcademIQ ERP — My Marks Page Logic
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

  loadMyMarks(student);
});

function buildSidebarNav() {
  const nav = document.getElementById('sidebar-nav');
  nav.innerHTML = `
    <div class="nav-section-label">Main</div>
    <a href="student-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
    <a href="my-profile.html" class="nav-item"><span class="nav-icon">👤</span><span class="nav-label">My Profile</span></a>
    <div class="nav-section-label">Academics</div>
    <a href="my-attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">My Attendance</span></a>
    <a href="my-marks.html" class="nav-item active"><span class="nav-icon">📊</span><span class="nav-label">My Marks</span></a>
    <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
    <div class="nav-section-label">Communication</div>
    <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>
  `;
}

function loadMyMarks(student) {
  const marks = DB.getStudentMarks(student.id);
  const totalSubjects = marks.length;
  const avgScore = marks.length ? Math.round(marks.reduce((sum, item) => sum + item.percentage, 0) / marks.length) : 0;
  const topGrades = marks.filter(item => item.grade === 'A+' || item.grade === 'A').length;
  const failures = marks.filter(item => item.grade === 'F').length;

  document.getElementById('marks-stats').innerHTML = `
    ${renderStatCard('📚', totalSubjects, 'Subjects', '', '')}
    ${renderStatCard('📊', avgScore + '%', 'Average Score', '', avgScore >= 80 ? 'up' : 'down')}
    ${renderStatCard('⭐', topGrades, 'A / A+ Grades', '', 'up')}
    ${renderStatCard('⚠️', failures, 'Failing Subjects', '', failures ? 'down' : 'up')}
  `;

  const tbody = document.getElementById('marks-tbody');
  if (!marks.length) {
    tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">📊</div><p>No marks data found.</p></div></td></tr>`;
    return;
  }

  tbody.innerHTML = marks.map(item => `
    <tr>
      <td>${item.subject}</td>
      <td style="text-align:center">${item.ia1}</td>
      <td style="text-align:center">${item.ia2}</td>
      <td style="text-align:center">${item.ia3}</td>
      <td style="text-align:center">${item.midterm}</td>
      <td style="text-align:center;font-weight:700;color:var(--primary-light)">${item.total}</td>
      <td style="text-align:center">${item.percentage}%</td>
      <td style="text-align:center"><span class="marks-grade ${gradeClass(item.grade)}">${item.grade}</span></td>
    </tr>`).join('');
}
