/* ============================================
   AcademIQ ERP — Timetable Module Logic
   ============================================ */

const SUBJECT_COLORS = {
  'Data Structures':  '#6C63FF',
  'Algorithms':       '#00D4AA',
  'DBMS':             '#FF6B9D',
  'Web Technology':   '#FFA502',
  'Python':           '#54A0FF',
  'Digital Electronics': '#2ED573',
  'Signals & Systems':'#FF4757',
  'VLSI':             '#A29BFE',
  'Microprocessors':  '#FD79A8',
  'Communication Systems': '#00B894',
  'Marketing':        '#E17055',
  'Finance':          '#6C5CE7',
  'HRM':              '#FDCB6E',
  'Operations':       '#74B9FF',
  'Business Law':     '#55EFC4',
  'Economics':        '#B2BEC3',
  'Lab':              '#636E72',
  'Project':          '#2D3436',
  'Seminar':          '#DFE6E9',
  'Case Study':       '#E84393',
  'Presentation':     '#0984E3',
  'Group Discussion': '#00CEC9',
  'Workshop':         '#6C63FF',
};

const TIMETABLE_BREAK_TYPES = {
  BREAK: 'Tea Break',
  LUNCH: 'Lunch Break',
  'TEA BREAK': 'Tea Break',
  'AFTERNOON BREAK': 'Afternoon Break',
};

function isTimetableBreakType(value) {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TIMETABLE_BREAK_TYPES, value);
}

function getTimetableBreakLabel(value) {
  return isTimetableBreakType(value) ? TIMETABLE_BREAK_TYPES[value] : '';
}

function getTimetableBreakIcon(value) {
  if (value === 'LUNCH') return '🍽️';
  if (value === 'AFTERNOON BREAK') return '🌥️';
  return '☕';
}

function ensureTimetableBreakStructure(tt) {
  const fixedBreaks = [
    { time: '10:50-11:00', type: 'BREAK' },
    { time: '12:45-13:30', type: 'LUNCH' },
    { time: '15:10-15:20', type: 'AFTERNOON BREAK' },
  ];
  if (!tt || !Array.isArray(tt.times) || !Array.isArray(tt.days) || typeof tt.departments !== 'object') {
    return tt;
  }

  const currentTimes = tt.times;
  const breakTimeSet = new Set(fixedBreaks.map(b => b.time));
  const hasAllBreaks = fixedBreaks.every(b => currentTimes.includes(b.time));
  if (hasAllBreaks && currentTimes.length === 11) {
    return tt;
  }

  const periodTimes = currentTimes.filter(time => !breakTimeSet.has(time));
  const rebuiltTimes = [];
  periodTimes.forEach((time, index) => {
    rebuiltTimes.push(time);
    if (index === 1) rebuiltTimes.push('10:50-11:00');
    if (index === 3) rebuiltTimes.push('12:45-13:30');
    if (index === 5) rebuiltTimes.push('15:10-15:20');
  });

  if (rebuiltTimes.length === currentTimes.length && rebuiltTimes.every((t, idx) => t === currentTimes[idx])) {
    return tt;
  }

  tt.times = rebuiltTimes;
  fixedBreaks.forEach(breakSlot => {
    Object.keys(tt.departments).forEach(deptCode => {
      const deptTT = tt.departments[deptCode];
      if (!Object.prototype.hasOwnProperty.call(deptTT, breakSlot.time)) {
        deptTT[breakSlot.time] = {};
      }
      tt.days.forEach(day => {
        deptTT[breakSlot.time][day] = breakSlot.type;
      });
    });
  });

  DB.updateTimetable(tt);
  return tt;
}

function isFixedBreakTime(time) {
  return DB.isFixedBreakTime(time);
}

function getFixedBreakType(time) {
  return DB.getFixedBreakTypeForTime(time);
}

document.addEventListener('DOMContentLoaded', () => {
  const session = Auth.getSession();
  if (!session) { window.location.href = '../index.html'; return; }
  Dashboard.session = session;
  Dashboard.init(session.role);
  buildSidebarNav(session.role);

  // If student, lock to their dept
  if (session.role === 'student') {
    const student = DB.findById(DB.KEYS.students, session.studentId);
    if (student) {
      const sel = document.getElementById('tt-dept-select');
      sel.value = student.department;
      sel.disabled = true;
    }
  }

  // Admins and staff can edit
  if (session.role === 'admin' || session.role === 'staff') {
    document.getElementById('edit-tt-btn').style.display = '';
  }

  showTodayBanner();
  renderTimetable();
});

function buildSidebarNav(role) {
  const nav = document.getElementById('sidebar-nav');
  const links = {
    admin: `<div class="nav-section-label">Main</div>
      <a href="admin-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
      <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
      <a href="registration.html" class="nav-item"><span class="nav-icon">📝</span><span class="nav-label">Registration</span></a>
      <div class="nav-section-label">Academics</div>
      <a href="attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">Attendance</span></a>
      <a href="marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">Marks</span></a>
      <a href="timetable.html" class="nav-item active"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
      <div class="nav-section-label">Communication</div>
      <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`,
    staff: `<div class="nav-section-label">Main</div>
      <a href="staff-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
      <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
      <div class="nav-section-label">Academics</div>
      <a href="attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">Attendance</span></a>
      <a href="marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">Marks</span></a>
      <a href="timetable.html" class="nav-item active"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
      <div class="nav-section-label">Communication</div>
      <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`,
    student: `<div class="nav-section-label">Main</div>
      <a href="student-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
      <a href="my-profile.html" class="nav-item"><span class="nav-icon">👤</span><span class="nav-label">My Profile</span></a>
      <div class="nav-section-label">Academics</div>
      <a href="my-attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">My Attendance</span></a>
      <a href="my-marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">My Marks</span></a>
      <a href="timetable.html" class="nav-item active"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
      <div class="nav-section-label">Communication</div>
      <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>`,
  };
  nav.innerHTML = links[role] || links.student;
}

function showTodayBanner() {
  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const today = days[new Date().getDay()];
  const banner = document.getElementById('today-banner');
  if (today === 'Saturday' || today === 'Sunday') {
    banner.innerHTML = `
      <div style="background:rgba(46,213,115,0.1);border:1px solid rgba(46,213,115,0.2);border-radius:var(--radius-lg);padding:14px 20px;display:flex;align-items:center;gap:12px">
        <span style="font-size:1.5rem">🎉</span>
        <div>
          <div style="font-weight:600;color:var(--success)">Weekend — No Classes!</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">Classes resume on Monday.</div>
        </div>
      </div>`;
  } else {
    banner.innerHTML = `
      <div style="background:rgba(108,99,255,0.1);border:1px solid rgba(108,99,255,0.2);border-radius:var(--radius-lg);padding:14px 20px;display:flex;align-items:center;gap:12px">
        <span style="font-size:1.5rem">📅</span>
        <div>
          <div style="font-weight:600;color:var(--primary-light)">Today is ${today}</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">Current day's column is highlighted in the timetable below.</div>
        </div>
      </div>`;
  }
}

function renderTimetable() {
  const dept = document.getElementById('tt-dept-select').value;
  document.getElementById('tt-dept-label').textContent = dept;
  const tt = ensureTimetableBreakStructure(DB.getObj(DB.KEYS.timetable));
  const deptTT = tt.departments?.[dept] || {};
  const times  = tt.times || [];
  const days   = tt.days  || ['Monday','Tuesday','Wednesday','Thursday','Friday'];

  const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const today    = dayNames[new Date().getDay()];

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  // Build grid HTML
  let html = `<div class="timetable-grid" style="grid-template-columns:90px repeat(${days.length},1fr)">`;

  // Header row
  html += `<div class="tt-header">Time</div>`;
  days.forEach(day => {
    const isToday = day === today;
    html += `<div class="tt-header" style="${isToday ? 'background:rgba(108,99,255,0.25);color:var(--primary-light)' : ''}">${day}${isToday ? ' ⬅' : ''}</div>`;
  });

  // Time rows
  times.forEach(time => {
    html += `<div class="tt-time">${time.replace('-','\n–')}</div>`;
    const [startStr] = time.split('-');
    const [sh, sm]   = startStr.split(':').map(Number);
    const slotMins   = sh * 60 + sm;
    const isCurrent  = today !== 'Sunday' && today !== 'Saturday' && Math.abs(slotMins - nowMins) < 60;

    days.forEach(day => {
      const defaultBreakValue = isFixedBreakTime(time) ? getFixedBreakType(time) : '';
      const cellBase = deptTT[time]?.[day];
      const cell = cellBase || defaultBreakValue || '—';
      const isToday  = day === today;
      const isBreakSlot = isTimetableBreakType(cell);
      const isLunchSlot = cell === 'LUNCH';
      const color    = SUBJECT_COLORS[cell] || 'var(--text-muted)';

      let cellClass  = 'tt-cell';
      let cellStyle  = '';
      if (isBreakSlot)  { cellClass += isLunchSlot ? ' lunch' : ' break'; }
      else if (isToday && isCurrent) {
        cellClass += ' highlight';
        cellStyle  = 'border:1px solid rgba(108,99,255,0.5);';
      } else if (isToday) {
        cellStyle = 'background:rgba(108,99,255,0.06);';
      }

      if (isBreakSlot) {
        html += `<div class="${cellClass}" style="${cellStyle}">${getTimetableBreakIcon(cell)} ${getTimetableBreakLabel(cell)}</div>`;
      } else {
        html += `<div class="${cellClass}" style="${cellStyle}">
          <div class="tt-subject" style="color:${color}">${cell}</div>
        </div>`;
      }
    });
  });

  html += `</div>`;
  document.getElementById('timetable-grid').innerHTML = html;

  // Build subject legend
  const subjects = new Set();
  times.forEach(time => {
    days.forEach(day => {
      const cell = deptTT[time]?.[day];
      if (cell && !DB.isBreakSlot(cell) && cell !== '—') {
        subjects.add(cell);
      }
    });
  });

  const legend = document.getElementById('subject-legend');
  legend.innerHTML = [...subjects].map(sub => {
    const color = SUBJECT_COLORS[sub] || '#aaa';
    return `<div style="display:flex;align-items:center;gap:6px;padding:6px 14px;background:${color}20;border:1px solid ${color}40;border-radius:var(--radius-full);font-size:0.78rem;font-weight:600;color:${color}">
      <div style="width:8px;height:8px;border-radius:50%;background:${color}"></div>
      ${sub}
    </div>`;
  }).join('');
}

function openEditTimetable() {
  const dept   = document.getElementById('tt-dept-select').value;
  const tt     = ensureTimetableBreakStructure(DB.getObj(DB.KEYS.timetable));
  const deptTT = tt.departments?.[dept] || {};
  const times  = tt.times || [];
  const days   = tt.days  || ['Monday','Tuesday','Wednesday','Thursday','Friday'];
  const departments = DB.get(DB.KEYS.departments).map(dep => dep.code);

  Modal.open(`
    <p style="color:var(--text-secondary);margin-bottom:16px;font-size:0.875rem">Edit timetable details for <strong style="color:var(--primary-light)">${dept}</strong>. You can update class details and review fixed break slots here.</p>
    <div style="display:grid;gap:14px;margin-bottom:18px">
      <label style="display:grid;gap:8px;font-size:0.9rem;">
        Department
        <select id="edit-tt-dept" class="input-field" style="width:100%;padding:10px 12px;border-radius:var(--radius-md);border:1px solid var(--border);background:var(--bg-input);color:var(--text-primary);font-family:var(--font-primary)">
          ${departments.map(code => `<option value="${code}" ${code === dept ? 'selected' : ''}>${code}</option>`).join('')}
        </select>
      </label>
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:0.78rem">
          <thead>
            <tr>
              <th style="padding:8px;border:1px solid var(--border);background:rgba(108,99,255,0.1)">Period</th>
              <th style="padding:8px;border:1px solid var(--border);background:rgba(108,99,255,0.1)">Start</th>
              <th style="padding:8px;border:1px solid var(--border);background:rgba(108,99,255,0.1)">End</th>
            </tr>
          </thead>
          <tbody>
            ${times.map((time, index) => {
              const [start, end] = time.split('-');
              const isBreakRow = isFixedBreakTime(time);
              return `<tr data-time-row="${time}">
                <td style="padding:6px 8px;border:1px solid var(--border);font-size:0.8rem;color:var(--text-muted)">${isBreakRow ? `Break ${getTimetableBreakLabel(getFixedBreakType(time))}` : `Period ${index + 1}`}</td>
                <td style="padding:6px 8px;border:1px solid var(--border)"><input type="time" data-period="start" data-old-time="${time}" value="${start}" class="input-field" style="width:100%;padding:8px 10px;border-radius:var(--radius-sm);border:1px solid var(--border);background:var(--bg-input);color:var(--text-primary);font-family:var(--font-primary);font-size:0.9rem" ${isBreakRow ? 'disabled' : ''} /></td>
                <td style="padding:6px 8px;border:1px solid var(--border)"><input type="time" data-period="end" data-old-time="${time}" value="${end}" class="input-field" style="width:100%;padding:8px 10px;border-radius:var(--radius-sm);border:1px solid var(--border);background:var(--bg-input);color:var(--text-primary);font-family:var(--font-primary);font-size:0.9rem" ${isBreakRow ? 'disabled' : ''} /></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
    <div style="overflow-x:auto;margin-bottom:18px">
      <table style="width:100%;border-collapse:collapse;font-size:0.78rem">
        <thead>
          <tr>
            <th style="padding:8px;border:1px solid var(--border);background:rgba(108,99,255,0.1)">Time Slot</th>
            ${days.map(d => `<th style="padding:8px;border:1px solid var(--border);background:rgba(108,99,255,0.1)">${d}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${times.map(time => {
            const isBreakRow = isFixedBreakTime(time);
            const fixedBreakType = getFixedBreakType(time);
            return `
            <tr>
              <td style="padding:6px 8px;border:1px solid var(--border);font-size:0.7rem;color:var(--text-muted);white-space:nowrap">${time}</td>
              ${days.map(day => {
                if (isBreakRow) {
                  return `<td style="padding:12px 10px;border:1px solid var(--border);color:var(--warning);font-weight:700;text-align:center">${getTimetableBreakLabel(fixedBreakType)}</td>`;
                }
                const val = deptTT[time]?.[day] || '';
                return `<td style="padding:4px;border:1px solid var(--border)">
                  <input type="text" value="${val}" data-time="${time}" data-day="${day}" placeholder="Subject or leave blank" class="input-field" style="width:100%;background:var(--bg-input);border:1px solid var(--border);border-radius:4px;color:var(--text-primary);padding:6px 8px;font-size:0.8rem;font-family:var(--font-primary)" />
                </td>`;
              }).join('')}
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
    <div class="modal-footer">
      <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
      <button class="btn-primary" onclick="saveTimetableEdit('${dept}')">Save Changes</button>
    </div>
  `, `✏️ Edit ${dept} Timetable`);
}

function saveTimetableEdit(dept) {
  const tt = DB.getObj(DB.KEYS.timetable);
  const originalDeptTT = tt.departments?.[dept] || {};
  const targetDept = document.getElementById('edit-tt-dept')?.value || dept;
  const days = tt.days || ['Monday','Tuesday','Wednesday','Thursday','Friday'];

  const timeRows = Array.from(document.querySelectorAll('#global-modal tr[data-time-row]'));
  const timeMap = {};
  const newDeptTT = {};
  const newTimes = [];

  for (const row of timeRows) {
    const oldTime = row.dataset.timeRow;
    const isBreakRow = isFixedBreakTime(oldTime);
    const start = row.querySelector('input[data-period="start"]')?.value || '';
    const end = row.querySelector('input[data-period="end"]')?.value || '';
    const formattedTime = isBreakRow ? oldTime : `${start}-${end}`;

    if (!start || !end) {
      Toast.error('Validation', 'All timetable slot start/end times must be filled.');
      return;
    }
    if (!isBreakRow && (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end))) {
      Toast.error('Validation', 'Enter valid start and end times for each period.');
      return;
    }
    if (newTimes.includes(formattedTime)) {
      Toast.error('Validation', 'Duplicate timetable slots are not allowed.');
      return;
    }

    newTimes.push(formattedTime);
    timeMap[oldTime] = formattedTime;
    newDeptTT[formattedTime] = { ...originalDeptTT[oldTime] };
  }

  const textInputs = document.querySelectorAll('#global-modal input[data-time][data-day]');
  textInputs.forEach(input => {
    const oldTime = input.dataset.time;
    const day = input.dataset.day;
    const timeKey = timeMap[oldTime] || oldTime;
    if (!newDeptTT[timeKey]) newDeptTT[timeKey] = {};
    newDeptTT[timeKey][day] = input.value.trim();
  });

  // Preserve fixed break rows even if the department schedule did not previously include them.
  for (const time of newTimes) {
    if (isFixedBreakTime(time)) {
      const breakType = getFixedBreakType(time);
      if (!newDeptTT[time]) newDeptTT[time] = {};
      days.forEach(day => {
        newDeptTT[time][day] = breakType;
      });
    }
  }

  tt.departments = { ...tt.departments, [targetDept]: newDeptTT };
  tt.times = newTimes;
  DB.updateTimetable(tt);

  if (targetDept !== dept) {
    document.getElementById('tt-dept-select').value = targetDept;
  }

  Modal.close();
  renderTimetable();
  Toast.success('Timetable Updated', `${targetDept} timetable has been saved.`);
}
