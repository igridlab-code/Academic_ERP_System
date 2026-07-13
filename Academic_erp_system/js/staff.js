/* ============================================
   AcademIQ ERP — Staff Dashboard Logic
   ============================================ */

let staffMember = null;
let deptStudents = [];

document.addEventListener('DOMContentLoaded', () => {
  if (!Dashboard.init('staff')) return;
  const session = Dashboard.session;

  staffMember = DB.findById(DB.KEYS.staff, session.staffId);
  if (!staffMember) {
    Toast.error('Error', 'Staff record not found.');
    return;
  }

  deptStudents = DB.getDepartmentStudents(staffMember.department);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  document.getElementById('greeting-time').textContent = greeting;
  document.getElementById('staff-welcome-name').textContent = staffMember.name;
  document.getElementById('staff-info-sub').textContent =
    `${staffMember.designation} • ${staffMember.department} Department`;
  document.getElementById('staff-dept-breadcrumb').textContent =
    `${staffMember.department} Department`;

  loadStaffStats();
  loadDeptAttendanceTable();
  loadStaffSchedule();
  loadNotices();
  setupQuickAttendance();
  setupStaffActivityControls();
  setupStaffAttendanceVerification();
  setupProfileDelete();
});

function setupStaffActivityControls() {
  const badge = document.getElementById('staff-current-status-badge');
  const typeInput = document.getElementById('activity-type');
  const noteInput = document.getElementById('activity-note');
  const saveBtn = document.getElementById('save-activity-btn');

  if (!badge || !typeInput || !noteInput || !saveBtn) return;

  const currentType = staffMember.currentActivityType || 'free';
  const currentNote = staffMember.currentActivityNote || '';
  typeInput.value = currentType;
  noteInput.value = currentNote;
  updateStaffStatusBadge();

  saveBtn.addEventListener('click', () => {
    const type = typeInput.value;
    const note = noteInput.value.trim();
    DB.setStaffActivity(staffMember.id, note, type);
    localStorage.setItem(DB.KEYS.staff, JSON.stringify(DB.get(DB.KEYS.staff)));
    staffMember = DB.findById(DB.KEYS.staff, staffMember.id);
    updateStaffStatusBadge();
    Toast.success('Status Saved', 'Your activity status has been updated.');
  });
}

function setupStaffAttendanceVerification() {
  const startBtn = document.getElementById('start-staff-attendance-btn');
  const captureBtn = document.getElementById('capture-staff-attendance-btn');
  const previewWrap = document.getElementById('staff-attendance-preview-wrap');
  const statusEl = document.getElementById('staff-attendance-status');
  const resultEl = document.getElementById('staff-attendance-result');
  const video = document.getElementById('staff-attendance-video');
  const canvas = document.getElementById('staff-attendance-canvas');
  const photoPreview = document.getElementById('staff-attendance-photo-preview');

  if (!startBtn || !captureBtn || !previewWrap || !statusEl || !resultEl || !video || !canvas || !photoPreview) return;

  let stream = null;
  let currentLocation = null;
  let pendingPhoto = null;
  let verificationReady = false;

  function setStatus(message, type = 'info') {
    const colorMap = {
      info: 'var(--text-secondary)',
      success: 'var(--success)',
      warning: 'var(--warning)',
      danger: 'var(--danger)'
    };
    statusEl.textContent = message;
    statusEl.style.color = colorMap[type] || colorMap.info;
  }

  function clearPreview() {
    photoPreview.innerHTML = '';
    pendingPhoto = null;
    previewWrap.style.display = 'none';
    captureBtn.style.display = 'none';
  }

  function renderLastVerification() {
    const records = DB.get(DB.KEYS.attendance).filter(item => item.role === 'staff' && item.staffId === staffMember.id && item.subject === 'Attendance');
    const latest = records.sort((a, b) => new Date(b.date || b.lastVerification?.timestamp || 0) - new Date(a.date || a.lastVerification?.timestamp || 0))[0];
    const latestEntry = latest?.records?.slice(-1)[0];
    if (!latestEntry) {
      resultEl.innerHTML = '<span style="color:var(--text-muted)">No attendance verification has been completed yet.</span>';
      return;
    }

    const isSuccess = latestEntry.verified;
    const label = isSuccess ? 'Verified' : 'Verification failed';
    const detail = isSuccess
      ? `Marked present at ${latestEntry.time || new Date(latestEntry.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
      : `Reason: ${latestEntry.reason || 'Camera or location verification did not pass.'}`;
    resultEl.innerHTML = `<strong style="color:${isSuccess ? 'var(--success)' : 'var(--warning)'}">${label}</strong> • ${detail}`;
  }

  function comparePhotos(capturedDataUrl, profilePhotoDataUrl) {
    const loadImage = (dataUrl) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = dataUrl;
    });

    return Promise.all([loadImage(capturedDataUrl), loadImage(profilePhotoDataUrl)]).then(([capturedImg, profileImg]) => {
      const tempCanvas = document.createElement('canvas');
      const tempCtx = tempCanvas.getContext('2d');
      tempCanvas.width = 24;
      tempCanvas.height = 24;
      tempCtx.drawImage(capturedImg, 0, 0, 24, 24);
      const capturedData = tempCtx.getImageData(0, 0, 24, 24).data;
      tempCtx.clearRect(0, 0, tempCanvas.width, tempCanvas.height);
      tempCtx.drawImage(profileImg, 0, 0, 24, 24);
      const profileData = tempCtx.getImageData(0, 0, 24, 24).data;

      let diff = 0;
      for (let index = 0; index < capturedData.length; index += 4) {
        diff += Math.abs(capturedData[index] - profileData[index]);
        diff += Math.abs(capturedData[index + 1] - profileData[index + 1]);
        diff += Math.abs(capturedData[index + 2] - profileData[index + 2]);
      }
      const normalized = 1 - (diff / (capturedData.length / 4) / 255 / 3);
      return Number(normalized.toFixed(3));
    });
  }

  function stopStream() {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      stream = null;
    }
    verificationReady = false;
    currentLocation = null;
    pendingPhoto = null;
    video.srcObject = null;
    clearPreview();
  }

  function finishVerificationAttempt(reason, details) {
    const now = new Date();
    const payload = {
      date: now.toISOString().split('T')[0],
      time: now.toTimeString().split(' ')[0],
      reason,
      location: currentLocation ? { lat: currentLocation.latitude, lng: currentLocation.longitude } : null,
      capturedPhoto: pendingPhoto,
      photoVerificationStatus: details.photoVerificationStatus || 'failed',
      locationVerificationStatus: details.locationVerificationStatus || 'failed',
      photoMatchScore: details.photoMatchScore ?? null,
      status: details.status || 'absent',
    };
    DB.markStaffAttendanceVerification(staffMember.id, payload);
    renderLastVerification();
    stopStream();
  }

  async function prepareSecureVerification() {
    if (stream) {
      stopStream();
    }

    startBtn.disabled = true;
    startBtn.textContent = 'Checking access…';
    setStatus('Requesting camera access…', 'info');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }
      const cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      stream = cameraStream;
      video.srcObject = stream;
      previewWrap.style.display = 'block';
      setStatus('Camera access granted. Checking location access…', 'info');

      if (!navigator.geolocation) {
        throw new Error('Location access is not supported in this browser.');
      }

      currentLocation = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          position => resolve(position.coords),
          error => {
            let message = 'Location access was denied or unavailable.';
            if (error.code === 1) message = 'Location permission was denied.';
            else if (error.code === 2) message = 'Location could not be determined.';
            else if (error.code === 3) message = 'Location request timed out.';
            reject(new Error(message));
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
        );
      });

      const campusOk = DB.isLocationInsideCampus(currentLocation.latitude, currentLocation.longitude);
      if (!campusOk) {
        throw new Error('You are outside the college campus area. Please move inside the campus and try again.');
      }

      verificationReady = true;
      captureBtn.style.display = 'inline-flex';
      startBtn.disabled = false;
      startBtn.textContent = 'Retry Verification';
      setStatus('Camera and GPS are ready. Capture a live photo to confirm attendance.', 'success');
      video.play().catch(() => {});
    } catch (error) {
      stopStream();
      startBtn.disabled = false;
      startBtn.textContent = 'Retry Verification';
      setStatus(error.message || 'Unable to start secure verification.', 'warning');
    }
  }

  startBtn.addEventListener('click', prepareSecureVerification);

  captureBtn.addEventListener('click', () => {
    if (!verificationReady || !stream || !currentLocation) {
      setStatus('Complete the secure verification step first.', 'warning');
      return;
    }

    canvas.width = video.videoWidth || 320;
    canvas.height = video.videoHeight || 240;
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    pendingPhoto = canvas.toDataURL('image/jpeg', 0.92);
    photoPreview.innerHTML = `<img src="${pendingPhoto}" alt="Captured staff photo" style="width:100%;max-width:320px;border-radius:12px;border:1px solid var(--border)" />`;
    setStatus('Photo captured. Comparing it with your profile photo…', 'info');

    const profileUser = DB.get(DB.KEYS.users).find(user => user.role === 'staff' && user.staffId === staffMember.id);
    if (!profileUser?.photo) {
      setStatus('Upload a profile photo first before using secure attendance.', 'warning');
      return;
    }

    comparePhotos(pendingPhoto, profileUser.photo)
      .then(score => {
        if (score < 0.72) {
          finishVerificationAttempt('Live photo did not match the registered profile photo.', {
            status: 'absent',
            photoVerificationStatus: 'failed',
            locationVerificationStatus: 'verified',
            photoMatchScore: score,
          });
          setStatus('Verification failed. The live photo did not match your profile photo.', 'warning');
          return;
        }

        const campusOk = DB.isLocationInsideCampus(currentLocation.latitude, currentLocation.longitude);
        if (!campusOk) {
          finishVerificationAttempt('You are outside the campus area.', {
            status: 'absent',
            photoVerificationStatus: 'verified',
            locationVerificationStatus: 'failed',
            photoMatchScore: score,
          });
          setStatus('Verification failed. You must be inside the college campus to mark attendance.', 'warning');
          return;
        }

        DB.markStaffAttendanceVerification(staffMember.id, {
          date: new Date().toISOString().split('T')[0],
          time: new Date().toTimeString().split(' ')[0],
          status: 'present',
          reason: '',
          location: { lat: currentLocation.latitude, lng: currentLocation.longitude },
          capturedPhoto: pendingPhoto,
          photoVerificationStatus: 'verified',
          locationVerificationStatus: 'verified',
          photoMatchScore: score,
        });
        setStatus('Attendance marked as present. Secure verification succeeded.', 'success');
        renderLastVerification();
        stopStream();
      })
      .catch(() => {
        setStatus('The photo could not be verified. Please try again.', 'warning');
      });
  });

  renderLastVerification();
}

function setupProfileDelete() {
  const deleteBtn = document.getElementById('delete-profile-btn');
  if (!deleteBtn) return;
  deleteBtn.addEventListener('click', () => {
    if (!staffMember) {
      Toast.error('Error', 'Staff record not loaded.');
      return;
    }
    Modal.confirm(`Delete your profile for <strong>${staffMember.name}</strong>? This will permanently remove your account and related records.`, () => {
      DB.deleteStaff(staffMember.id);
      Toast.success('Deleted', 'Your profile has been removed.');
      setTimeout(() => Auth.logout(), 500);
    });
  });
}

function updateStaffStatusBadge() {
  const badge = document.getElementById('staff-current-status-badge');
  if (!badge || !staffMember) return;
  const current = DB.getStaffCurrentState(staffMember);
  badge.textContent = `${current.label}${current.note ? ` • ${current.note}` : ''}`;
  badge.style.background = current.color || 'var(--info)';
  badge.style.color = 'white';
}

function loadStaffStats() {
  const students  = deptStudents.length;
  const subjects  = (staffMember.subjects || []).length;
  const attendance = DB.get(DB.KEYS.attendance).filter(a => a.department === staffMember.department);
  let totalPresent = 0, totalClasses = 0;
  attendance.forEach(a => { totalPresent += a.presentClasses; totalClasses += a.totalClasses; });
  const avgAtt = totalClasses ? Math.round((totalPresent / totalClasses) * 100) : 0;

  document.getElementById('staff-stats').innerHTML = `
    ${renderStatCard('🎓', students, 'Dept Students', '', '')}
    ${renderStatCard('📚', subjects, 'Subjects Taught', '', '')}
    ${renderStatCard('📋', avgAtt + '%', 'Dept Avg Attendance', '', '')}
    ${renderStatCard('📊', DB.get(DB.KEYS.marks).filter(m => m.department === staffMember.department).length, 'Marks Records', '', '')}
  `;
}

function loadDeptAttendanceTable() {
  const tbody = document.getElementById('staff-att-table');
  tbody.innerHTML = deptStudents.slice(0, 8).map(s => {
    const att = DB.getStudentAttendance(s.id);
    let totalPresent = 0, totalClasses = 0;
    att.forEach(a => { totalPresent += a.presentClasses; totalClasses += a.totalClasses; });
    const pct = totalClasses ? Math.round((totalPresent / totalClasses) * 100) : 0;
    const type = pct >= 85 ? 'success' : pct >= 75 ? 'warning' : 'danger';
    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            ${renderAvatar(s.name, 'sm')}
            <span>${s.name}</span>
          </div>
        </td>
        <td><code style="color:var(--primary-light);font-size:0.8rem">${s.rollNo}</code></td>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            <div class="progress-bar" style="flex:1">
              <div class="progress-fill ${pct < 75 ? 'danger' : pct < 85 ? 'warning' : ''}" style="width:${pct}%"></div>
            </div>
            <span style="font-size:0.8rem;font-weight:700;color:var(--${type === 'success' ? 'success' : type === 'warning' ? 'warning' : 'danger'})">${pct}%</span>
          </div>
        </td>
        <td>${renderBadge(pct >= 75 ? 'Regular' : 'Irregular', type)}</td>
        <td><button class="btn-danger btn-sm" onclick="deleteDeptStudent(${s.id})">Delete</button></td>
      </tr>`;
  }).join('');
}

function deleteDeptStudent(studentId) {
  const student = DB.findById(DB.KEYS.students, studentId);
  if (!student) return;
  if (!staffMember || staffMember.department !== student.department) {
    Toast.error('Access denied', 'You may only delete students assigned to your department.');
    return;
  }
  Modal.confirm(`Delete <strong>${student.name}</strong> from ${student.department}? This will permanently remove their profile, attendance, and marks.`, () => {
    DB.deleteStudent(student.id);
    deptStudents = DB.getDepartmentStudents(staffMember.department);
    loadDeptAttendanceTable();
    loadStaffStats();
    Toast.success('Deleted', `${student.name} has been removed.`);
  });
}

function setupQuickAttendance() {
  const subjectSelect = document.getElementById('quick-subject');
  const dateInput = document.getElementById('quick-date');
  dateInput.value = new Date().toISOString().split('T')[0];
  dateInput.setAttribute('inputmode', 'numeric');
  dateInput.setAttribute('placeholder', 'YYYY-MM-DD');
  dateInput.addEventListener('blur', () => {
    const normalized = DB.normalizeDateValue(dateInput.value);
    if (normalized) dateInput.value = normalized;
  });

  (staffMember.subjects || []).forEach(sub => {
    const opt = document.createElement('option');
    opt.value = sub;
    opt.textContent = sub;
    subjectSelect.appendChild(opt);
  });

  document.getElementById('load-att-btn').addEventListener('click', () => {
    const subject = subjectSelect.value;
    if (!subject) { Toast.warning('Select Subject', 'Please select a subject.'); return; }
    renderQuickAttList(subject);
  });

  document.getElementById('save-quick-att').addEventListener('click', saveQuickAttendance);
}

function renderQuickAttList(subject) {
  const listEl = document.getElementById('quick-att-list');
  listEl.innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:12px">
      <button class="btn-success btn-sm" onclick="markAllQuick('present')">✓ Mark All Present</button>
      <button class="btn-danger btn-sm" onclick="markAllQuick('absent')">✗ Mark All Absent</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px" id="att-checkboxes">
      ${deptStudents.map(s => `
        <label style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--bg-input);border-radius:var(--radius-md);cursor:pointer;border:1px solid var(--border);transition:all 0.15s ease" data-student-id="${s.id}">
          ${renderAvatar(s.name, 'sm')}
          <div style="flex:1">
            <div style="font-size:0.85rem;font-weight:600">${s.name}</div>
            <div style="font-size:0.72rem;color:var(--text-muted)">${s.rollNo}</div>
          </div>
          <input type="checkbox" class="att-check" data-student-id="${s.id}" checked style="width:16px;height:16px;accent-color:var(--primary)" />
          <span style="font-size:0.75rem;font-weight:700;color:var(--success)">P</span>
        </label>
      `).join('')}
    </div>`;

  document.querySelectorAll('.att-check').forEach(cb => {
    cb.addEventListener('change', (e) => {
      const label = e.target.closest('label');
      const span = label.querySelector('span');
      if (e.target.checked) {
        span.textContent = 'P';
        span.style.color = 'var(--success)';
        label.style.borderColor = 'rgba(46,213,115,0.3)';
      } else {
        span.textContent = 'A';
        span.style.color = 'var(--danger)';
        label.style.borderColor = 'rgba(255,71,87,0.3)';
      }
    });
  });

  document.getElementById('quick-att-students').style.display = 'block';
  document.getElementById('load-att-btn').style.display = 'none';
}

window.markAllQuick = function(status) {
  document.querySelectorAll('.att-check').forEach(cb => {
    cb.checked = status === 'present';
    cb.dispatchEvent(new Event('change'));
  });
};

function saveQuickAttendance() {
  const subject = document.getElementById('quick-subject').value;
  const dateInput = document.getElementById('quick-date');
  const date = DB.normalizeDateValue(dateInput.value);
  if (!date) {
    Toast.error('Invalid Date', 'Please enter a valid date in YYYY-MM-DD or DD/MM/YYYY format.');
    return;
  }
  const checks  = document.querySelectorAll('.att-check');
  let saved = 0;

  checks.forEach(cb => {
    const studentId = parseInt(cb.dataset.studentId);
    const status    = cb.checked ? 'present' : 'absent';
    const existing  = DB.get(DB.KEYS.attendance).find(a => a.studentId === studentId && a.subject === subject);
    if (existing) {
      existing.records.push({ day: existing.totalClasses + 1, status, date });
      if (status === 'present') existing.presentClasses++;
      existing.totalClasses++;
      DB.update(DB.KEYS.attendance, existing.id, existing);
    }
    saved++;
  });

  Toast.success('Attendance Saved', `Marked attendance for ${saved} students in ${subject}`);
  document.getElementById('quick-att-students').style.display = 'none';
  document.getElementById('load-att-btn').style.display = '';
}

function loadStaffSchedule() {
  const tt = DB.getObj(DB.KEYS.timetable);
  const container = document.getElementById('staff-schedule');
  const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const today = dayNames[new Date().getDay()];

  if (today === 'Sunday' || today === 'Saturday') {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🎉</div><p>No classes today!</p></div>`;
    return;
  }

  const deptTT = tt.departments?.[staffMember.department] || {};
  const times  = tt.times || [];
  const slots  = [];
  times.forEach(time => {
    const cell = deptTT[time]?.[today] || DB.getFixedBreakTypeForTime(time);
    if (cell && !DB.isBreakSlot(cell)) {
      slots.push({ time, subject: cell });
    }
  });

  if (!slots.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">📅</div><p>No classes today.</p></div>`;
    return;
  }

  container.innerHTML = `<div class="mini-schedule">` + slots.map(slot => {
    const [start] = slot.time.split('-');
    return `
      <div class="schedule-item">
        <div class="schedule-time-col">
          <span class="schedule-time">${start}</span>
          <div class="schedule-dot"></div>
          <div class="schedule-line"></div>
        </div>
        <div class="schedule-content">
          <div class="schedule-subject">${slot.subject}</div>
          <div class="schedule-room">${slot.time} • ${staffMember.department}</div>
        </div>
      </div>`;
  }).join('') + `</div>`;
}

function loadNotices() {
  const notices = DB.get(DB.KEYS.notices).slice(0, 3);
  const container = document.getElementById('staff-notices');
  const catMap = { urgent: 'danger', important: 'warning', info: 'info', general: 'teal' };
  container.innerHTML = notices.map(n => `
    <div style="padding:10px 0;border-bottom:1px solid var(--border)">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div style="font-size:0.85rem;font-weight:600;color:var(--text-primary)">${n.title}</div>
        ${renderBadge(n.category, catMap[n.category] || 'primary')}
      </div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-top:3px">${formatDate(n.date)}</div>
    </div>
  `).join('');
}
