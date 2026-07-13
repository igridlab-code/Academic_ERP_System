/* ============================================
   AcademIQ ERP — Marks Module Logic
   ============================================ */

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
  configureDeptFilter();
  loadMarksStats();
  loadMarksTable();
  populateStudentSelect();
});

function buildSidebarNav(role) {
  const nav = document.getElementById('sidebar-nav');
  const commonLinks = `
    <div class="nav-section-label">Academics</div>
    <a href="attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">Attendance</span></a>
    <a href="marks.html" class="nav-item active"><span class="nav-icon">📊</span><span class="nav-label">Marks</span></a>
    <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
    <div class="nav-section-label">Communication</div>
    <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`;
  if (role === 'admin') {
    nav.innerHTML = `
      <div class="nav-section-label">Main</div>
      <a href="admin-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
      <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
      <a href="registration.html" class="nav-item"><span class="nav-icon">📝</span><span class="nav-label">Registration</span></a>
      ${commonLinks}`;
  } else {
    nav.innerHTML = `
      <div class="nav-section-label">Main</div>
      <a href="staff-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
      <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
      ${commonLinks}`;
  }
}

function loadMarksStats() {
  const marks = currentUser?.role === 'staff' && currentStaff
    ? DB.getStaffClassMarks(currentStaff.id)
    : DB.get(DB.KEYS.marks);

  const grades = { 'A+': 0, 'A': 0, 'B': 0, 'C': 0, 'D': 0, 'F': 0 };
  const studentIds = new Set();
  marks.forEach(m => {
    grades[m.grade] = (grades[m.grade] || 0) + 1;
    studentIds.add(m.studentId);
  });
  const avgAll = marks.length ? Math.round(marks.reduce((s,m) => s + m.percentage, 0) / marks.length) : 0;
  const studentsEvaluated = studentIds.size;

  document.getElementById('marks-stats').innerHTML = `
    ${renderStatCard('📊', avgAll + '%', 'Overall Average', '', '')}
    ${renderStatCard('⭐', grades['A+'] + grades['A'], 'A / A+ Grades', '', 'up')}
    ${renderStatCard('📚', studentsEvaluated, currentUser?.role === 'staff' ? 'Students in Dept' : 'Students Evaluated', '', '')}
    ${renderStatCard('⚠️', grades['F'], 'Failing Subjects', '', 'down')}
  `;
}

function loadMarksTable() {
  const dept = document.getElementById('marks-dept-filter')?.value || '';
  let students = currentUser?.role === 'staff' && currentStaff
    ? DB.getDepartmentStudents(currentStaff.department)
    : DB.get(DB.KEYS.students);
  if (dept && currentUser?.role !== 'staff') students = students.filter(s => s.department === dept);

  const allowedMarks = currentUser?.role === 'staff' && currentStaff
    ? DB.getStaffClassMarks(currentStaff.id)
    : DB.get(DB.KEYS.marks);

  const tbody = document.getElementById('marks-tbody');
  tbody.innerHTML = students.map(s => {
    const marks = allowedMarks.filter(m => m.studentId === s.id);
    if (!marks.length) return '';
    const avg = Math.round(marks.reduce((sum, m) => sum + m.percentage, 0) / marks.length);
    const topMark = marks.reduce((a, b) => a.percentage > b.percentage ? a : b);
    const grades = marks.map(m => m.grade);
    const gradeCount = {};
    grades.forEach(g => gradeCount[g] = (gradeCount[g] || 0) + 1);
    const topGrade = Object.entries(gradeCount).sort((a,b) => b[1]-a[1])[0]?.[0] || '—';

    return `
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
        <td><code style="color:var(--primary-light);font-size:0.82rem">${s.rollNo}</code></td>
        <td>${renderBadge(s.department, 'primary')}</td>
        <td style="text-align:center">${marks.length}</td>
        <td>
          <div class="progress-bar" style="min-width:80px;display:inline-block;vertical-align:middle;margin-right:8px">
            <div class="progress-fill ${avg < 50 ? 'danger' : avg < 70 ? 'warning' : ''}" style="width:${avg}%"></div>
          </div>
          <strong style="color:var(--primary-light)">${avg}%</strong>
        </td>
        <td><span class="marks-grade ${gradeClass(topGrade)}">${topGrade}</span></td>
        <td style="font-size:0.8rem;color:var(--text-secondary)">${topMark.subject}</td>
        <td>
          <button class="btn-secondary btn-sm" onclick="viewReportCard(${s.id})">Report Card</button>
        </td>
      </tr>`;
  }).join('');
}

function filterMarksTable(query) {
  const q = query.toLowerCase();
  document.querySelectorAll('#marks-tbody tr').forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

function configureDeptFilter() {
  const deptFilter = document.getElementById('marks-dept-filter');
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

function populateStudentSelect() {
  const students = currentUser?.role === 'staff' && currentStaff
    ? DB.getDepartmentStudents(currentStaff.department)
    : DB.get(DB.KEYS.students);
  const sel = document.getElementById('student-select-marks');
  students.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.name} (${s.rollNo})`;
    sel.appendChild(opt);
  });
}

function switchMarksTab(tab) {
  document.getElementById('marks-tab-all').style.display    = tab === 'all'    ? '' : 'none';
  document.getElementById('marks-tab-report').style.display = tab === 'report' ? '' : 'none';
  document.getElementById('tab-marks-all').classList.toggle('active', tab === 'all');
  document.getElementById('tab-marks-report').classList.toggle('active', tab === 'report');
}

function viewReportCard(studentId) {
  switchMarksTab('report');
  document.getElementById('student-select-marks').value = studentId;
  loadReportCard();
}

function loadReportCard() {
  const id = parseInt(document.getElementById('student-select-marks').value);
  if (!id) return;
  const student = DB.findById(DB.KEYS.students, id);
  const marks = currentUser?.role === 'staff' && currentStaff
    ? DB.getStaffClassMarks(currentStaff.id).filter(m => m.studentId === id)
    : DB.getStudentMarks(id);
  const container = document.getElementById('report-card-content');

  if (!marks.length) {
    container.innerHTML = '<p style="color:var(--text-muted)">No marks found for this student.</p>';
    return;
  }

  const avg = Math.round(marks.reduce((s,m) => s + m.percentage, 0) / marks.length);
  const overallGrade = avg >= 90 ? 'A+' : avg >= 80 ? 'A' : avg >= 70 ? 'B' : avg >= 60 ? 'C' : avg >= 50 ? 'D' : 'F';
  const totalMarks = marks.reduce((s,m) => s + m.total, 0);
  const maxMarks   = marks.reduce((s,m) => s + m.maxTotal, 0);

  container.innerHTML = `
    <div class="section-block">
      <!-- Report Header -->
      <div style="background:var(--gradient-primary);padding:var(--spacing-xl);border-radius:var(--radius-lg) var(--radius-lg) 0 0;text-align:center">
        <div style="font-size:0.75rem;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:rgba(255,255,255,0.7);margin-bottom:4px">AcademIQ ERP — Official Report Card</div>
        <h2 style="font-size:1.6rem;font-family:var(--font-display);color:white;margin:0">${student.name}</h2>
        <div style="color:rgba(255,255,255,0.85);margin-top:6px;font-size:0.9rem">${student.rollNo} • ${student.department} • Year ${student.year}</div>
      </div>

      <!-- Summary Row -->
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:0;border-bottom:1px solid var(--border)">
        ${[
          ['Total Marks', `${totalMarks}/${maxMarks}`],
          ['Percentage', avg + '%'],
          ['Overall Grade', overallGrade],
          ['Subjects', marks.length],
        ].map(([l,v]) => `
          <div style="padding:16px;text-align:center;border-right:1px solid var(--border)">
            <div style="font-size:1.4rem;font-weight:800;font-family:var(--font-display);background:var(--gradient-primary);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text">${v}</div>
            <div style="font-size:0.72rem;color:var(--text-muted);font-weight:600;text-transform:uppercase;letter-spacing:0.05em;margin-top:2px">${l}</div>
          </div>`).join('')}
      </div>

      <!-- Marks Table -->
      <div class="table-wrapper" style="border:none">
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>IA-1 (25)</th>
              <th>IA-2 (25)</th>
              <th>IA-3 (25)</th>
              <th>Mid-Term (50)</th>
              <th>Total (100)</th>
              <th>%</th>
              <th>Grade</th>
            </tr>
          </thead>
          <tbody>
            ${marks.map(m => `
              <tr>
                <td style="font-weight:600">${m.subject}</td>
                <td style="text-align:center">${m.ia1}</td>
                <td style="text-align:center">${m.ia2}</td>
                <td style="text-align:center">${m.ia3}</td>
                <td style="text-align:center">${m.midterm}</td>
                <td style="text-align:center;font-weight:700;color:var(--primary-light)">${m.total}</td>
                <td style="text-align:center">${m.percentage}%</td>
                <td style="text-align:center"><span class="marks-grade ${gradeClass(m.grade)}">${m.grade}</span></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <!-- Footer -->
      <div style="padding:16px 20px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border)">
        <div style="font-size:0.78rem;color:var(--text-muted)">Generated on ${new Date().toLocaleDateString('en-IN', {day:'2-digit',month:'long',year:'numeric'})}</div>
        <button class="btn-primary btn-sm" onclick="window.print()">🖨️ Print Report Card</button>
      </div>
    </div>`;
}

function openAddMarks() {
  const subjects = currentUser?.role === 'staff' && currentStaff
    ? currentStaff.subjects
    : ['Data Structures', 'Algorithms', 'DBMS', 'Web Technology', 'Python', 'Digital Electronics', 'Signals & Systems', 'Marketing', 'Finance'];
  const students = currentUser?.role === 'staff' && currentStaff
    ? DB.getDepartmentStudents(currentStaff.department)
    : DB.get(DB.KEYS.students);
  Modal.open(`
    <div class="form-grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">
      <div class="form-group" style="margin:0;grid-column:1/-1">
        <label>Student</label>
        <select id="marks-student-sel">
          <option value="">Select Student</option>
          ${students.map(s => `<option value="${s.id}">${s.name} (${s.rollNo})</option>`).join('')}
        </select>
      </div>
      <div class="form-group" style="margin:0;grid-column:1/-1">
        <label>Subject</label>
        <select id="marks-subject-sel">
          ${subjects.map(s => `<option value="${s}">${s}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" style="margin:0">
        <label>IA-1 (out of 25)</label>
        <input type="number" id="marks-ia1" min="0" max="25" value="20" />
      </div>
      <div class="form-group" style="margin:0">
        <label>IA-2 (out of 25)</label>
        <input type="number" id="marks-ia2" min="0" max="25" value="22" />
      </div>
      <div class="form-group" style="margin:0">
        <label>IA-3 (out of 25)</label>
        <input type="number" id="marks-ia3" min="0" max="25" value="21" />
      </div>
      <div class="form-group" style="margin:0">
        <label>Mid-Term (out of 50)</label>
        <input type="number" id="marks-mid" min="0" max="50" value="40" />
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
      <button class="btn-primary" onclick="saveMarks()">Save Marks</button>
    </div>
  `, '📊 Enter Marks');
}

function saveMarks() {
  const studentId = parseInt(document.getElementById('marks-student-sel').value);
  const subject   = document.getElementById('marks-subject-sel').value;
  const ia1       = parseInt(document.getElementById('marks-ia1').value) || 0;
  const ia2       = parseInt(document.getElementById('marks-ia2').value) || 0;
  const ia3       = parseInt(document.getElementById('marks-ia3').value) || 0;
  const midterm   = parseInt(document.getElementById('marks-mid').value) || 0;

  if (!studentId) { Toast.warning('Required', 'Please select a student.'); return; }
  if (!subject) { Toast.warning('Required', 'Please select a subject.'); return; }

  const student = DB.findById(DB.KEYS.students, studentId);
  if (!student) { Toast.error('Invalid Student', 'Selected student could not be found.'); return; }

  if (currentUser?.role === 'staff' && currentStaff) {
    if (student.department !== currentStaff.department) {
      Toast.error('Access denied', 'You may only enter marks for students in your department.');
      return;
    }
    if (!currentStaff.subjects.includes(subject)) {
      Toast.error('Access denied', 'You may only enter marks for your assigned subjects.');
      return;
    }
  }

  const total      = ia1 + ia2 + ia3 + midterm;
  const maxTotal   = 100;
  const percentage = Math.round((total / maxTotal) * 100);
  const grade      = percentage >= 90 ? 'A+' : percentage >= 80 ? 'A' : percentage >= 70 ? 'B' : percentage >= 60 ? 'C' : percentage >= 50 ? 'D' : 'F';

  const existing = DB.get(DB.KEYS.marks).find(m => m.studentId === studentId && m.subject === subject);
  if (existing) {
    DB.update(DB.KEYS.marks, existing.id, { ia1, ia2, ia3, midterm, total, percentage, grade });
    Toast.success('Marks Updated', `Marks updated for ${student?.name} in ${subject}.`);
  } else {
    DB.push(DB.KEYS.marks, { id: DB.nextId(DB.KEYS.marks), studentId, department: student?.department || 'CSE', subject, ia1, ia2, ia3, midterm, total, maxTotal, percentage, grade });
    Toast.success('Marks Saved', `Marks saved for ${student?.name} in ${subject}.`);
  }
  Modal.close();
  loadMarksTable();
  loadMarksStats();
}
