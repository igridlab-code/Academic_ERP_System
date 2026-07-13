/* ============================================
   AcademIQ ERP — Student Dashboard Logic
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
  if (!Dashboard.init('student')) return;
  const session = Dashboard.session;

  const student = DB.findById(DB.KEYS.students, session.studentId);
  if (!student) {
    Toast.error('Error', 'Student record not found.');
    return;
  }

  // Greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  document.getElementById('greeting-time').textContent = greeting;
  document.getElementById('student-welcome-name').textContent = student.name;
  document.getElementById('student-info-sub').textContent =
    `${student.department} • Year ${student.year} • Roll No: ${student.rollNo}`;
  document.getElementById('student-dept-breadcrumb').textContent =
    `${student.department} — Year ${student.year}`;

  loadStudentStats(student);
  loadAttendanceSummary(student);
  loadMarksSummary(student);
  loadTodaySchedule(student);
  loadNotices();
});

function loadStudentStats(student) {
  const attendance = DB.getStudentAttendance(student.id);
  const marks      = DB.getStudentMarks(student.id);

  let totalPresent = 0, totalClasses = 0;
  attendance.forEach(a => { totalPresent += a.presentClasses; totalClasses += a.totalClasses; });
  const avgAtt = totalClasses ? Math.round((totalPresent / totalClasses) * 100) : 0;

  const avgMarks = marks.length
    ? Math.round(marks.reduce((s, m) => s + m.percentage, 0) / marks.length)
    : 0;

  const aPlus = marks.filter(m => m.grade === 'A+' || m.grade === 'A').length;

  document.getElementById('student-stats').innerHTML = `
    ${renderStatCard('📋', avgAtt + '%', 'Avg Attendance', avgAtt >= 75 ? 'Good Standing' : 'Needs Improvement', avgAtt >= 75 ? 'up' : 'down')}
    ${renderStatCard('📊', avgMarks + '%', 'Avg Score', 'Across all subjects', '')}
    ${renderStatCard('⭐', aPlus, 'A/A+ Grades', 'This semester', 'up')}
    ${renderStatCard('📚', marks.length, 'Subjects', student.department + ' curriculum', '')}
  `;

  // Animate
  document.querySelectorAll('#student-stats .stat-value').forEach(el => {
    const raw = el.textContent;
    const num = parseInt(raw.replace(/\D/g, ''));
    if (!isNaN(num) && num > 0) {
      const suffix = raw.replace(/[\d,]/g, '');
      el.textContent = '0' + suffix;
      let cur = 0;
      const step = num / 40;
      const t = setInterval(() => {
        cur = Math.min(cur + step, num);
        el.textContent = Math.round(cur) + suffix;
        if (cur >= num) clearInterval(t);
      }, 20);
    }
  });
}

function loadAttendanceSummary(student) {
  const attendance = DB.getStudentAttendance(student.id).slice(0, 5);
  const container  = document.getElementById('att-summary');
  if (!attendance.length) {
    container.innerHTML = '<p style="color:var(--text-muted);font-size:0.85rem">No attendance data.</p>';
    return;
  }
  container.innerHTML = attendance.map(a => {
    const pct = a.totalClasses ? Math.round((a.presentClasses / a.totalClasses) * 100) : 0;
    const color = pct >= 85 ? 'var(--success)' : pct >= 75 ? 'var(--warning)' : 'var(--danger)';
    return `
      <div class="attendance-bar-row">
        <div class="att-label" style="font-size:0.78rem">${a.subject}</div>
        <div class="att-bar">
          <div class="att-fill" style="background:${color};width:0%" data-width="${pct}"></div>
        </div>
        <div class="att-pct" style="color:${color}">${pct}%</div>
      </div>`;
  }).join('');
  setTimeout(() => animateProgressBars(), 300);
}

function loadMarksSummary(student) {
  const marks = DB.getStudentMarks(student.id).slice(0, 5);
  const container = document.getElementById('marks-summary');
  if (!marks.length) {
    container.innerHTML = '<p style="color:var(--text-muted);font-size:0.85rem">No marks data.</p>';
    return;
  }
  container.innerHTML = marks.map(m => `
    <div class="marks-subject-row">
      <div class="marks-subject">${m.subject}</div>
      <div class="marks-score" style="color:var(--primary-light)">${m.total}<span style="font-size:0.75rem;color:var(--text-muted)">/${m.maxTotal}</span></div>
      <div class="marks-grade ${gradeClass(m.grade)}">${m.grade}</div>
    </div>
  `).join('');
}

function loadTodaySchedule(student) {
  const tt = DB.getObj(DB.KEYS.timetable);
  const container = document.getElementById('today-schedule');
  const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const today = dayNames[new Date().getDay()];

  if (today === 'Sunday' || today === 'Saturday') {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🎉</div><p>No classes today — Enjoy your weekend!</p></div>`;
    return;
  }

  const deptTT = tt.departments?.[student.department] || tt.departments?.CSE;
  if (!deptTT) { container.innerHTML = '<p style="color:var(--text-muted)">Timetable not available.</p>'; return; }

  const times = tt.times || [];
  const slots = [];
  times.forEach(time => {
    const cell = deptTT[time]?.[today] || DB.getFixedBreakTypeForTime(time);
    if (cell && !DB.isBreakSlot(cell)) {
      slots.push({ time, subject: cell });
    }
  });

  if (!slots.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">📅</div><p>No classes scheduled today.</p></div>`;
    return;
  }

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  container.innerHTML = `<div class="mini-schedule">` + slots.map(slot => {
    const [start] = slot.time.split('-');
    const [sh, sm] = start.split(':').map(Number);
    const slotMinutes = sh * 60 + sm;
    const isNow = Math.abs(slotMinutes - nowMinutes) < 60;
    return `
      <div class="schedule-item">
        <div class="schedule-time-col">
          <span class="schedule-time">${start}</span>
          <div class="schedule-dot" style="${isNow ? 'background:var(--success)' : ''}"></div>
          <div class="schedule-line"></div>
        </div>
        <div class="schedule-content ${isNow ? 'active' : ''}" style="${isNow ? 'border-color:var(--secondary);background:rgba(0,212,170,0.08)' : ''}">
          <div class="schedule-subject">${slot.subject} ${isNow ? '🟢' : ''}</div>
          <div class="schedule-room">${slot.time}</div>
        </div>
      </div>`;
  }).join('') + `</div>`;
}

function loadNotices() {
  const notices = DB.get(DB.KEYS.notices).slice(0, 3);
  const container = document.getElementById('student-notices');
  const catMap = { urgent: 'danger', important: 'warning', info: 'info', general: 'teal' };
  container.innerHTML = notices.map(n => `
    <div style="padding:10px 0;border-bottom:1px solid var(--border)">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
        <div style="font-size:0.85rem;font-weight:600;color:var(--text-primary)">${n.title}</div>
        ${renderBadge(n.category, catMap[n.category] || 'primary')}
      </div>
      <div style="font-size:0.72rem;color:var(--text-muted)">${formatDate(n.date)} • ${n.author}</div>
    </div>
  `).join('');
}
