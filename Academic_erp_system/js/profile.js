/* ============================================
   AcademIQ ERP — My Profile Page Logic
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
  const session = Auth.getSession();
  if (!session) {
    window.location.href = '../index.html';
    return;
  }

  // Ensure shared dashboard UI is initialized and sidebar nav is built
  Dashboard.session = session;
  Dashboard.init(session.role);
  buildProfileSidebar(session.role);

  const profileUser = DB.get(DB.KEYS.users).find(u => u.id === session.userId);
  if (!profileUser) {
    Toast.error('Error', 'Unable to load profile.');
    return;
  }

  const profileRecord = profileUser.role === 'student'
    ? DB.findById(DB.KEYS.students, profileUser.studentId)
    : profileUser.role === 'staff'
      ? DB.findById(DB.KEYS.staff, profileUser.staffId)
      : null;

  currentProfileUser = profileUser;
  currentProfileRecord = profileRecord;
  renderProfile(profileUser, profileRecord);
  setupPhotoUploader();
  setupProfileActions();
});

let currentProfileUser = null;
let currentProfileRecord = null;

function setupPhotoUploader() {
  const fileInput = document.getElementById('profile-photo-input');
  const uploadBtn = document.getElementById('upload-photo-btn');
  const removeBtn = document.getElementById('remove-photo-btn');

  uploadBtn?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', handlePhotoUpload);
  removeBtn?.addEventListener('click', handlePhotoRemove);
}

function handlePhotoUpload(event) {
  const file = event.target?.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    Toast.error('Invalid File', 'Please upload a valid image file.');
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const photoData = reader.result;
    if (!currentProfileUser) return;
    DB.update(DB.KEYS.users, currentProfileUser.id, { photo: photoData });
    currentProfileUser.photo = photoData;
    renderProfile(currentProfileUser, currentProfileRecord);
    Toast.success('Photo Updated', 'Your profile photo was saved successfully.');
  };
  reader.readAsDataURL(file);
}

function handlePhotoRemove() {
  if (!currentProfileUser) return;
  DB.update(DB.KEYS.users, currentProfileUser.id, { photo: null });
  currentProfileUser.photo = null;
  renderProfile(currentProfileUser, currentProfileRecord);
  Toast.success('Photo Removed', 'Your profile photo has been cleared.');
}

function setupProfileActions() {
  document.getElementById('edit-profile-btn')?.addEventListener('click', openEditProfileModal);
  document.getElementById('download-cv-btn')?.addEventListener('click', downloadProfileCV);
  document.getElementById('print-profile-btn')?.addEventListener('click', printProfileCV);
}

function openEditProfileModal() {
  if (!currentProfileUser) return;
  const record = currentProfileRecord || {};
  const isStudent = currentProfileUser.role === 'student';
  const isStaff = currentProfileUser.role === 'staff';

  const subjectValue = isStaff ? (record.subjects || []).join(', ') : '';
  const content = `
    <form id="edit-profile-form" class="form-grid" style="display:grid;gap:16px;">
      <div class="form-group full-width">
        <label for="edit-name">Full Name *</label>
        <input type="text" id="edit-name" value="${escapeHtml(currentProfileUser.name)}" required />
      </div>
      <div class="form-group full-width">
        <label for="edit-email">Email *</label>
        <input type="email" id="edit-email" value="${escapeHtml(currentProfileUser.email)}" required />
      </div>
      <div class="form-group full-width">
        <label for="edit-phone">Phone *</label>
        <input type="tel" id="edit-phone" value="${escapeHtml(record.phone || '')}" required />
      </div>
      <div class="form-group full-width">
        <label for="edit-address">Address</label>
        <textarea id="edit-address" rows="3">${escapeHtml(record.address || '')}</textarea>
      </div>
      ${isStudent ? `
        <div class="form-group full-width">
          <label for="edit-parent-name">Parent / Guardian Name</label>
          <input type="text" id="edit-parent-name" value="${escapeHtml(record.parentName || '')}" />
        </div>
        <div class="form-group full-width">
          <label for="edit-parent-phone">Parent Phone</label>
          <input type="tel" id="edit-parent-phone" value="${escapeHtml(record.parentPhone || '')}" />
        </div>
      ` : ''}
      ${isStaff ? `
        <div class="form-group full-width">
          <label for="edit-designation">Designation</label>
          <input type="text" id="edit-designation" value="${escapeHtml(record.designation || '')}" />
        </div>
        <div class="form-group full-width">
          <label for="edit-qualification">Qualification</label>
          <input type="text" id="edit-qualification" value="${escapeHtml(record.qualification || '')}" />
        </div>
        <div class="form-group full-width">
          <label for="edit-subjects">Assigned Subjects</label>
          <input type="text" id="edit-subjects" placeholder="Comma separated subjects" value="${escapeHtml(subjectValue)}" />
        </div>
      ` : ''}
      <div class="modal-footer" style="padding:0;display:flex;justify-content:flex-end;">
        <button type="button" class="btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="submit" class="btn-primary">Save Changes</button>
      </div>
    </form>
  `;

  Modal.open(content, 'Edit Profile');
  document.getElementById('edit-profile-form')?.addEventListener('submit', handleProfileSave);
}

function handleProfileSave(event) {
  event.preventDefault();
  if (!currentProfileUser) return;

  const name = document.getElementById('edit-name').value.trim();
  const email = document.getElementById('edit-email').value.trim();
  const phone = document.getElementById('edit-phone').value.trim();
  const address = document.getElementById('edit-address').value.trim();
  const parentName = document.getElementById('edit-parent-name')?.value.trim() || '';
  const parentPhone = document.getElementById('edit-parent-phone')?.value.trim() || '';
  const designation = document.getElementById('edit-designation')?.value.trim() || '';
  const qualification = document.getElementById('edit-qualification')?.value.trim() || '';
  const subjects = document.getElementById('edit-subjects')?.value.trim().split(',').map(s => s.trim()).filter(Boolean) || [];

  if (!name) { Toast.error('Validation', 'Name is required.'); return; }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { Toast.error('Validation', 'Please enter a valid email.'); return; }
  if (!phone || !/^\d{10}$/.test(phone)) { Toast.error('Validation', 'Phone must be exactly 10 digits.'); return; }

  const otherUsers = DB.get(DB.KEYS.users).filter(u => u.id !== currentProfileUser.id);
  if (otherUsers.some(u => u.email === email)) {
    Toast.error('Validation', 'This email is already in use.');
    return;
  }

  const updatedUser = { ...currentProfileUser, name, email };
  DB.update(DB.KEYS.users, currentProfileUser.id, { name, email });
  currentProfileUser = DB.findById(DB.KEYS.users, currentProfileUser.id);

  if (currentProfileRecord) {
    const updates = { phone, address };
    if (currentProfileUser.role === 'student') {
      updates.parentName = parentName;
      updates.parentPhone = parentPhone;
    }
    if (currentProfileUser.role === 'staff') {
      updates.designation = designation;
      updates.qualification = qualification;
      updates.subjects = subjects;
    }
    DB.update(currentProfileUser.role === 'student' ? DB.KEYS.students : DB.KEYS.staff, currentProfileRecord.id, updates);
    currentProfileRecord = DB.findById(currentProfileUser.role === 'student' ? DB.KEYS.students : DB.KEYS.staff, currentProfileRecord.id);
  }

  const session = Auth.getSession();
  if (session) {
    session.name = name;
    session.username = currentProfileUser.username;
    sessionStorage.setItem(DB.KEYS.session, JSON.stringify(session));
  }

  renderProfile(currentProfileUser, currentProfileRecord);
  Modal.close();
  Toast.success('Saved', 'Your profile was updated successfully.');
}

function downloadProfileCV() {
  if (!currentProfileUser) return;
  if (!window.html2canvas || !window.jspdf) {
    Toast.error('Download Failed', 'Required PDF tools are not available.');
    return;
  }

  const tempContainer = document.createElement('div');
  tempContainer.style.position = 'fixed';
  tempContainer.style.left = '-9999px';
  tempContainer.style.top = '-9999px';
  tempContainer.style.width = '1200px';
  tempContainer.style.padding = '32px';
  tempContainer.style.background = '#ffffff';
  tempContainer.innerHTML = buildPrintableProfileHtml(currentProfileUser, currentProfileRecord);
  document.body.appendChild(tempContainer);

  html2canvas(tempContainer, { scale: 2, backgroundColor: '#ffffff', useCORS: true }).then(canvas => {
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    const pdf = new jspdf.jsPDF('p', 'mm', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth() - 20;
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    let position = 10;
    pdf.addImage(imgData, 'JPEG', 10, position, pdfWidth, pdfHeight);

    const pageHeight = pdf.internal.pageSize.getHeight();
    let heightLeft = pdfHeight - pageHeight + 10;
    while (heightLeft > 0) {
      pdf.addPage();
      pdf.addImage(imgData, 'JPEG', 10, -heightLeft + 10, pdfWidth, pdfHeight);
      heightLeft -= pageHeight;
    }

    const fileName = `${currentProfileUser.name.replace(/\s+/g, '_')}_CV.pdf`;
    pdf.save(fileName);
    tempContainer.remove();
    Toast.success('Download Started', 'Your profile CV PDF is being downloaded.');
  }).catch(() => {
    tempContainer.remove();
    Toast.error('Download Failed', 'Unable to generate PDF. Please try again.');
  });
}

function printProfileCV() {
  if (!currentProfileUser) return;
  const printHtml = buildPrintableProfileHtml(currentProfileUser, currentProfileRecord, true);
  const printWindow = window.open('', '_blank', 'width=900,height=720');
  if (!printWindow) {
    Toast.error('Print Failed', 'Unable to open print preview.');
    return;
  }
  printWindow.document.write(`<!doctype html><html><head><title>${escapeHtml(currentProfileUser.name)} - Profile</title><style>
    body{margin:0;padding:24px;font-family:Inter,system-ui,Arial,sans-serif;color:#111;background:#fff;}
    .profile-card{max-width:860px;margin:0 auto;border:1px solid #e0e0e0;border-radius:16px;padding:24px;}
    .profile-header{display:flex;align-items:center;gap:20px;margin-bottom:24px;}
    .profile-photo{width:120px;height:120px;border-radius:18px;overflow:hidden;background:#f4f4f4;display:flex;align-items:center;justify-content:center;font-size:2.4rem;color:#555;}
    .profile-photo img{width:100%;height:100%;object-fit:cover;}
    .profile-title{margin:0;font-size:2rem;line-height:1.1;color:#111;}
    .profile-subtitle{margin:6px 0 0;color:#555;font-size:0.95rem;}
    .badge{display:inline-block;padding:6px 12px;border-radius:999px;background:#1d4ed8;color:#fff;font-size:0.82rem;}
    .section{margin-top:24px;}
    .section h2{font-size:1rem;margin-bottom:12px;color:#111;border-bottom:1px solid #e5e7eb;padding-bottom:8px;}
    .detail-row{display:grid;grid-template-columns:180px minmax(0,1fr);gap:10px;padding:10px 0;border-bottom:1px solid #f3f4f6;}
    .detail-label{font-weight:700;color:#444;}
    .detail-value{color:#111;}
    .section-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px;}
    @media print{body{padding:0;} .profile-card{border:none;border-radius:0;padding:0;} .no-print{display:none;}}</style></head><body>${printHtml}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  printWindow.onload = () => printWindow.print();
}

function buildPrintableProfileHtml(user, record, forPrint = false) {
  const roleLabel = user.role.charAt(0).toUpperCase() + user.role.slice(1);
  const profileImg = user.photo
    ? `<img src="${user.photo}" alt="Profile Photo" />`
    : `<div class="profile-photo">${escapeHtml(getInitials(user.name || user.username))}</div>`;

  const rows = [];
  rows.push({ label: 'Full Name', value: user.name || user.username });
  rows.push({ label: 'Role', value: roleLabel });
  rows.push({ label: 'Username', value: user.username });
  rows.push({ label: 'Email', value: user.email || '—' });
  rows.push({ label: 'Phone', value: (record?.phone || '—') });
  rows.push({ label: 'Address', value: (record?.address || '—') });

  if (user.role === 'student') {
    rows.push({ label: 'Roll Number', value: record?.rollNo || '—' });
    rows.push({ label: 'Department', value: record?.department || '—' });
    rows.push({ label: 'Year', value: record?.year || '—' });
    rows.push({ label: 'Date of Birth', value: record?.dob ? formatDate(record.dob) : '—' });
    rows.push({ label: 'Admission Date', value: record?.admissionDate ? formatDate(record.admissionDate) : '—' });
    rows.push({ label: 'Blood Group', value: record?.bloodGroup || '—' });
    rows.push({ label: 'Parent/Guardian', value: record?.parentName || '—' });
    rows.push({ label: 'Parent Phone', value: record?.parentPhone || '—' });
    rows.push({ label: 'Status', value: record?.status || '—' });
  }
  if (user.role === 'staff') {
    rows.push({ label: 'Department', value: record?.department || '—' });
    rows.push({ label: 'Designation', value: record?.designation || '—' });
    rows.push({ label: 'Qualification', value: record?.qualification || '—' });
    rows.push({ label: 'Joined On', value: record?.joinDate ? formatDate(record.joinDate) : '—' });
    rows.push({ label: 'Subjects', value: (record?.subjects || []).join(', ') || '—' });
    rows.push({ label: 'Current Status', value: record?.currentActivityType ? DB.getFacultyStatusInfo(record).label : '—' });
  }
  if (user.role === 'admin') {
    rows.push({ label: 'Access Level', value: 'Full administrative access' });
  }

  const detailHtml = rows.map(item => `
    <div class="detail-row">
      <div class="detail-label">${escapeHtml(item.label)}</div>
      <div class="detail-value">${escapeHtml(item.value)}</div>
    </div>
  `).join('');

  const header = `
    <div class="profile-card">
      <div class="profile-header">
        <div class="profile-photo" style="width:120px;height:120px;border-radius:18px;overflow:hidden;background:#f4f4f5;display:flex;align-items:center;justify-content:center;">${profileImg}</div>
        <div>
          <h1 class="profile-title">${escapeHtml(user.name || user.username)}</h1>
          <div class="profile-subtitle">${escapeHtml(roleLabel)}${record?.department ? ` • ${escapeHtml(record.department)}` : ''}</div>
          <div style="margin-top:10px;"><span class="badge">${escapeHtml(roleLabel)} Profile</span></div>
        </div>
      </div>
      <div class="section">
        <h2>Profile Summary</h2>
        ${detailHtml}
      </div>
    </div>
  `;

  return header;
}

function escapeHtml(value) {
  if (!value) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function buildProfileSidebar(role) {
  const nav = document.getElementById('sidebar-nav');
  const studentLinks = `
    <div class="nav-section-label">Main</div>
    <a href="student-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
    <a href="my-profile.html" class="nav-item active"><span class="nav-icon">👤</span><span class="nav-label">My Profile</span></a>
    <div class="nav-section-label">Academics</div>
    <a href="my-attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">My Attendance</span></a>
    <a href="my-marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">My Marks</span></a>
    <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
    <div class="nav-section-label">Communication</div>
    <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>
  `;
  const staffLinks = `
    <div class="nav-section-label">Main</div>
    <a href="staff-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
    <a href="my-profile.html" class="nav-item active"><span class="nav-icon">👤</span><span class="nav-label">My Profile</span></a>
    <div class="nav-section-label">Academics</div>
    <a href="attendance.html" class="nav-item"><span class="nav-icon">📋</span><span class="nav-label">Attendance</span></a>
    <a href="marks.html" class="nav-item"><span class="nav-icon">📊</span><span class="nav-label">Marks</span></a>
    <a href="timetable.html" class="nav-item"><span class="nav-icon">🗓️</span><span class="nav-label">Timetable</span></a>
    <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
    <div class="nav-section-label">Communication</div>
    <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>
  `;
  const adminLinks = `
    <div class="nav-section-label">Main</div>
    <a href="admin-dashboard.html" class="nav-item"><span class="nav-icon">🏠</span><span class="nav-label">Dashboard</span></a>
    <a href="my-profile.html" class="nav-item active"><span class="nav-icon">👤</span><span class="nav-label">My Profile</span></a>
    <div class="nav-section-label">Management</div>
    <a href="students.html" class="nav-item"><span class="nav-icon">🎓</span><span class="nav-label">Students</span></a>
    <a href="staff.html" class="nav-item"><span class="nav-icon">👩‍🏫</span><span class="nav-label">Staff</span></a>
    <a href="registration.html" class="nav-item"><span class="nav-icon">📝</span><span class="nav-label">Registration</span></a>
    <div class="nav-section-label">Communication</div>
    <a href="noticeboard.html" class="nav-item"><span class="nav-icon">📢</span><span class="nav-label">Notice Board</span></a>
  `;
  nav.innerHTML = role === 'admin' ? adminLinks : role === 'staff' ? staffLinks : studentLinks;
}

function renderProfile(user, record) {
  const roleLabel = user.role.charAt(0).toUpperCase() + user.role.slice(1);
  const avatar = document.getElementById('profile-card-avatar');
  const photoImg = document.getElementById('profile-photo-img');

  document.getElementById('profile-card-name').textContent = user.name || user.username;
  const subtitle = user.role === 'staff' && record ? `${roleLabel} • ${record.designation}` : roleLabel;
  document.getElementById('profile-card-role').textContent = subtitle;
  document.getElementById('profile-card-email').textContent = user.email ? `Email: ${user.email}` : 'Email: —';
  document.getElementById('profile-card-phone').textContent = record?.phone ? `Phone: ${record.phone}` : 'Phone: —';
  const profileBadge = document.getElementById('profile-status-badge');
  if (profileBadge) {
    if (user.role === 'staff' && record) {
      const currentStatusInfo = DB.getFacultyStatusInfo(record);
      profileBadge.textContent = currentStatusInfo.label;
      profileBadge.className = `badge badge-${currentStatusInfo.badge}`;
    } else {
      profileBadge.textContent = roleLabel;
      profileBadge.className = 'badge badge-info';
    }
  }
  document.getElementById('profile-hero-label').textContent = user.role === 'staff' ? 'Staff Profile' : user.role === 'admin' ? 'Admin Profile' : 'Student Profile';
  document.getElementById('profile-intro').textContent = user.role === 'staff'
    ? `Details of your teaching profile and department information.`
    : user.role === 'admin'
      ? `Administrative account details and access summary.`
      : `Your account details and campus profile.`;

  if (avatar) avatar.textContent = getInitials(user.name || user.username);
  if (photoImg) {
    if (user.photo) {
      photoImg.src = user.photo;
      photoImg.hidden = false;
      avatar.style.display = 'none';
      document.getElementById('remove-photo-btn').style.display = '';
    } else {
      photoImg.hidden = true;
      avatar.style.display = 'flex';
      document.getElementById('remove-photo-btn').style.display = 'none';
    }
  }

  const details = [];
  details.push({ label: 'Username', value: user.username });
  details.push({ label: 'Account Role', value: roleLabel });
  details.push({ label: 'Registered On', value: new Date(user.createdAt || user.loginTime || Date.now()).toLocaleDateString('en-IN') });

  document.getElementById('profile-role-value').textContent = roleLabel;
  document.getElementById('profile-member-since').textContent = new Date(user.createdAt || user.loginTime || Date.now()).toLocaleDateString('en-IN');
  document.getElementById('profile-last-login').textContent = new Date(user.loginTime || Date.now()).toLocaleString('en-IN');

  if (user.role === 'student' && record) {
    details.push({ label: 'Roll Number', value: record.rollNo });
    details.push({ label: 'Department', value: record.department });
    details.push({ label: 'Year', value: record.year });
    details.push({ label: 'Date of Birth', value: formatDate(record.dob) });
    details.push({ label: 'Gender', value: record.gender });
    details.push({ label: 'Blood Group', value: record.bloodGroup });
    details.push({ label: 'Parent/Guardian', value: record.parentName });
    details.push({ label: 'Parent Phone', value: record.parentPhone });
    details.push({ label: 'Admission Date', value: formatDate(record.admissionDate) });
    details.push({ label: 'Current Status', value: record.status });
  }

  if (user.role === 'staff' && record) {
    details.push({ label: 'Department', value: record.department });
    details.push({ label: 'Designation', value: record.designation });
    details.push({ label: 'Subjects', value: (record.subjects || []).join(', ') });
    details.push({ label: 'Joined On', value: formatDate(record.joinDate) });
    details.push({ label: 'Qualification', value: record.qualification });
  }

  if (user.role === 'admin') {
    details.push({ label: 'System Access', value: 'Full access' });
  }

  const list = document.getElementById('profile-details-list');
  list.innerHTML = details.map(item => `
    <div class="profile-detail-item">
      <div class="profile-detail-label">${item.label}</div>
      <div class="profile-detail-value">${item.value || '—'}</div>
    </div>
  `).join('');

  if (user.role === 'staff' && record) {
    setProfileSecondaryPanel(
      'Teaching Overview',
      'Only your assigned class and academic performance details are shown here.',
      'Restricted',
      () => renderStaffProfileDetails(user, record)
    );
    setupStaffProfileStatusPanel(record);
  } else if (user.role === 'student' && record) {
    setProfileSecondaryPanel(
      'Department Timetable',
      `Weekly timetable for the ${record.department} department.`,
      record.department,
      () => renderStudentProfileTimetable(record)
    );
    const statusPanel = document.getElementById('profile-status-panel');
    if (statusPanel) statusPanel.style.display = 'none';
  } else {
    setProfileSecondaryPanel('Profile Summary', 'Your profile details are displayed above.', 'Info', () => {
      const content = document.getElementById('profile-secondary-content');
      if (content) {
        content.innerHTML = `
          <div class="profile-detail-item">
            <div class="profile-detail-label">Info</div>
            <div class="profile-detail-value">No extra profile details available.</div>
          </div>`;
      }
    });
    const statusPanel = document.getElementById('profile-status-panel');
    if (statusPanel) statusPanel.style.display = 'none';
  }
}

function setProfileSecondaryPanel(title, description, badgeText, renderFn) {
  const titleEl = document.getElementById('profile-secondary-title');
  const descEl = document.getElementById('profile-secondary-description');
  const badgeEl = document.getElementById('profile-secondary-badge');
  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.textContent = description;
  if (badgeEl) {
    badgeEl.textContent = badgeText;
    badgeEl.className = badgeText === 'Restricted' ? 'badge badge-info' : 'badge badge-primary';
  }
  if (renderFn) renderFn();
}

function renderStudentProfileTimetable(record) {
  const container = document.getElementById('profile-secondary-content');
  if (!container) return;

  const tt = DB.getObj(DB.KEYS.timetable) || {};
  const dept = record.department;
  const deptTT = tt.departments?.[dept] || null;
  const days = tt.days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const times = tt.times || [];

  if (!deptTT || !times.length) {
    container.innerHTML = `<div class="profile-detail-item"><div class="profile-detail-label">Timetable</div><div class="profile-detail-value">No timetable available for ${dept} department.</div></div>`;
    return;
  }

  const rows = times.map(time => {
    const cells = days.map(day => {
      const cell = deptTT[time]?.[day] || DB.getFixedBreakTypeForTime(time) || '—';
      const display = DB.isBreakSlot(cell)
        ? `<span style="color:var(--warning);font-weight:600">${DB.getBreakLabel(cell)}</span>`
        : cell;
      return `<td>${display}</td>`;
    }).join('');
    return `<tr><td>${time}</td>${cells}</tr>`;
  }).join('');

  container.innerHTML = `
    <div class="table-wrapper" style="overflow:auto;">
      <table class="faculty-table" style="min-width:100%;">
        <thead>
          <tr>
            <th>Time</th>
            ${days.map(day => `<th>${day}</th>`).join('')}
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function setupStaffProfileStatusPanel(record) {
  const statusPanel = document.getElementById('profile-status-panel');
  if (!statusPanel) return;

  const statusInfo = DB.getFacultyStatusInfo(record);
  statusPanel.style.display = '';
  const badge = document.getElementById('profile-current-status-badge');
  const typeInput = document.getElementById('profile-status-type');
  const noteInput = document.getElementById('profile-status-note');
  const saveBtn = document.getElementById('save-profile-status');
  const statusUpdatedText = document.getElementById('profile-status-updated-text');

  if (badge) {
    badge.textContent = `${statusInfo.label}${statusInfo.note ? ` • ${statusInfo.note}` : ''}`;
    badge.className = `badge badge-${statusInfo.badge}`;
  }
  if (typeInput) typeInput.value = record.currentActivityType || 'free';
  if (noteInput) noteInput.value = record.currentActivityNote || '';
  if (statusUpdatedText) statusUpdatedText.textContent = statusInfo.lastUpdatedText ? `Last updated ${statusInfo.lastUpdatedText}` : 'Status not updated yet';

  if (saveBtn) {
    saveBtn.onclick = () => {
      const type = typeInput?.value || 'free';
      const note = noteInput?.value.trim() || '';
      DB.setStaffActivity(record.id, note, type);
      const updated = DB.findById(DB.KEYS.staff, record.id);
      if (!updated) return;
      renderProfile(currentProfileUser, updated);
      Toast.success('Status Updated', 'Your current activity has been saved.');
    };
  }
}

function renderStaffProfileDetails(user, record) {
  const attendanceRecord = DB.getStaffAttendance(user.staffId)[0] || { totalClasses: 0, presentClasses: 0, subject: 'Attendance' };
  const attendancePct = attendanceRecord.totalClasses ? Math.round((attendanceRecord.presentClasses / attendanceRecord.totalClasses) * 100) : 0;
  const assignedStudents = DB.getStaffAssignedStudents(user.staffId);
  const classMarks = DB.getStaffClassMarks(user.staffId);
  const recentStudents = assignedStudents.slice(0, 5).map(s => `${s.name} (${s.rollNo})`).join(', ') || 'None assigned yet';
  const avgScore = classMarks.length
    ? Math.round(classMarks.reduce((sum, item) => sum + item.percentage, 0) / classMarks.length)
    : 0;

  const panel = document.getElementById('profile-secondary-content');
  if (!panel) return;

  panel.innerHTML = `
    <div class="profile-detail-item">
      <div class="profile-detail-label">My Attendance</div>
      <div class="profile-detail-value">${attendanceRecord.presentClasses}/${attendanceRecord.totalClasses} (${attendancePct}%)</div>
    </div>
    <div class="profile-detail-item">
      <div class="profile-detail-label">Assigned Students</div>
      <div class="profile-detail-value">${assignedStudents.length}</div>
    </div>
    <div class="profile-detail-item">
      <div class="profile-detail-label">Subjects Taught</div>
      <div class="profile-detail-value">${(record.subjects || []).join(', ') || '—'}</div>
    </div>
    <div class="profile-detail-item">
      <div class="profile-detail-label">Class Marks Records</div>
      <div class="profile-detail-value">${classMarks.length}</div>
    </div>
    <div class="profile-detail-item" style="grid-column:1/-1">
      <div class="profile-detail-label">Top Assigned Students</div>
      <div class="profile-detail-value">${recentStudents}</div>
    </div>
    <div class="profile-detail-item" style="grid-column:1/-1">
      <div class="profile-detail-label">Average Class Score</div>
      <div class="profile-detail-value">${avgScore}%</div>
    </div>
  `;
}
