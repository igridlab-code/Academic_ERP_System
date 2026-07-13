/* ============================================
   AcademIQ ERP — Registration Logic
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
  const admInput = document.getElementById('reg-admission');
  const joinInput = document.getElementById('reg-join-date');
  const dobInput = document.getElementById('reg-dob');
  if (admInput) admInput.value = new Date().toISOString().split('T')[0];
  if (joinInput) joinInput.value = new Date().toISOString().split('T')[0];
  if (dobInput) dobInput.value = new Date().toISOString().split('T')[0];

  [admInput, joinInput, dobInput].forEach(field => {
    if (!field) return;
    field.setAttribute('inputmode', 'numeric');
    field.setAttribute('placeholder', 'YYYY-MM-DD');
    field.addEventListener('blur', () => {
      const normalized = DB.normalizeDateValue(field.value);
      if (normalized) field.value = normalized;
    });
  });

  const studentDept = document.getElementById('reg-dept');
  const staffDept = document.getElementById('reg-dept-staff');
  studentDept?.addEventListener('change', updateRollPreview);
  staffDept?.addEventListener('change', updateRollPreview);

  const textInputs = [
    document.getElementById('reg-fname'),
    document.getElementById('reg-lname'),
    document.getElementById('reg-email'),
  ];
  textInputs.forEach(input => input?.addEventListener('input', updateRollPreview));

  document.getElementById('reg-mode-student')?.addEventListener('click', () => setRegistrationMode('student'));
  document.getElementById('reg-mode-staff')?.addEventListener('click', () => setRegistrationMode('staff'));

  const queryType = new URLSearchParams(window.location.search).get('type');
  setRegistrationMode(queryType === 'staff' ? 'staff' : 'student');

  const form = document.getElementById('reg-form');
  form?.addEventListener('submit', handleRegistration);
});

function setSectionDisabled(section, disabled) {
  section.querySelectorAll('input, select, textarea').forEach(el => {
    el.disabled = disabled;
  });
}

function setRegistrationMode(mode) {
  const isStudent = mode === 'student';
  const studentSections = document.querySelectorAll('.student-only');
  const staffSections = document.querySelectorAll('.staff-only');

  studentSections.forEach(section => {
    section.style.display = isStudent ? '' : 'none';
    setSectionDisabled(section, !isStudent);
  });
  staffSections.forEach(section => {
    section.style.display = isStudent ? 'none' : '';
    setSectionDisabled(section, isStudent);
  });

  document.getElementById('reg-page-title').textContent = isStudent ? 'Student Registration' : 'Staff Registration';
  document.getElementById('reg-page-desc').textContent = isStudent
    ? 'Fill in the details below to register as a new student.'
    : 'Fill in the details below to register a new staff member.';
  document.getElementById('reg-btn-text').textContent = isStudent ? '🎓 Register Student' : '👩‍🏫 Register Staff';
  document.getElementById('preview-label').textContent = isStudent ? 'Roll Number' : 'Staff Username';
  document.getElementById('reg-type').value = mode;

  document.getElementById('reg-mode-student')?.classList.toggle('active', isStudent);
  document.getElementById('reg-mode-staff')?.classList.toggle('active', !isStudent);

  updateRollPreview();
}

function updateRollPreview() {
  const mode = document.getElementById('reg-type').value;
  const previewEl = document.getElementById('roll-preview');

  if (mode === 'student') {
    const dept = document.getElementById('reg-dept').value;
    if (!dept) {
      previewEl.textContent = 'Will be auto-generated';
      return;
    }
    previewEl.textContent = DB.generateRollNo(dept);
    return;
  }

  const fname = document.getElementById('reg-fname').value.trim();
  const lname = document.getElementById('reg-lname').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const username = generateStaffUsername(fname, lname, email);
  previewEl.textContent = username ? username : 'Will be auto-generated';
}

function generateStaffUsername(fname, lname, email) {
  let base = '';
  if (fname && lname) {
    base = `${fname}.${lname}`;
  } else if (email) {
    base = email.split('@')[0];
  }
  base = base.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase();
  if (!base) return null;

  const users = DB.get(DB.KEYS.users);
  let username = base;
  let suffix = 1;
  while (users.some(u => u.username === username)) {
    username = `${base}${suffix}`;
    suffix += 1;
  }
  return username;
}

async function handleRegistration(e) {
  e.preventDefault();
  const errEl = document.getElementById('reg-error');
  errEl.classList.remove('visible');

  const mode = document.getElementById('reg-type').value || 'student';
  const fname = document.getElementById('reg-fname').value.trim();
  const lname = document.getElementById('reg-lname').value.trim();
  const dob = DB.normalizeDateValue(document.getElementById('reg-dob').value);
  const gender = document.getElementById('reg-gender').value;
  const blood = document.getElementById('reg-blood').value;
  const address = document.getElementById('reg-address').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const phone = document.getElementById('reg-phone').value.trim();
  const password = document.getElementById('reg-password').value;
  const confirmPw = document.getElementById('reg-confirm-pw').value;
  const fullName = `${fname} ${lname}`;

  if (!fname || !lname) { showError('Please enter first and last name.'); return; }
  if (!dob) { showError('Please enter a valid date of birth (YYYY-MM-DD or DD/MM/YYYY).'); return; }
  if (!gender) { showError('Please select gender.'); return; }
  if (!email || !phone) { showError('Please fill in contact information.'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError('Please enter a valid email address.'); return; }
  if (!/^\d{10}$/.test(phone)) { showError('Phone number must be exactly 10 digits.'); return; }
  if (password.length < 6) { showError('Password must be at least 6 characters.'); return; }
  if (password !== confirmPw) { showError('Passwords do not match.'); return; }

  const users = DB.get(DB.KEYS.users);
  if (users.some(u => u.email === email)) { showError('This email is already registered.'); return; }

  const btn = document.getElementById('reg-submit-btn');
  document.getElementById('reg-btn-text').textContent = '⏳ Registering…';
  btn.disabled = true;
  await new Promise(r => setTimeout(r, 800));

  if (mode === 'student') {
    const dept = document.getElementById('reg-dept').value;
    const year = document.getElementById('reg-year').value;
    const admission = DB.normalizeDateValue(document.getElementById('reg-admission').value);
    const parentName = document.getElementById('reg-parent-name').value.trim();
    const parentPhone = document.getElementById('reg-parent-phone').value.trim();

    if (!dept) { showError('Please select a department.'); return; }
    if (!year) { showError('Please select year.'); return; }
    if (!admission) { showError('Please enter a valid admission date (YYYY-MM-DD or DD/MM/YYYY).'); return; }
    if (!parentName || !parentPhone) { showError('Please enter parent or guardian contact details.'); return; }

    const rollNo = DB.generateRollNo(dept);
    const student = {
      id: DB.nextId(DB.KEYS.students),
      rollNo,
      name: fullName,
      email,
      phone,
      department: dept,
      year,
      dob,
      address,
      gender,
      bloodGroup: blood || 'Not Specified',
      parentName,
      parentPhone,
      admissionDate: admission,
      status: 'active',
    };
    DB.push(DB.KEYS.students, student);

    const user = {
      id: DB.nextId(DB.KEYS.users),
      username: rollNo,
      password,
      role: 'student',
      studentId: student.id,
      name: fullName,
      email,
    };
    DB.push(DB.KEYS.users, user);
    _seedNewStudentData(student);

    displaySuccess({
      title: 'Student Name',
      titleValue: fullName,
      valueHeading: 'Roll Number (Username)',
      value: rollNo,
      metaHeading: 'Department',
      metaValue: `${dept} — Year ${year}`,
      warning: '⚠️ Please note your Roll Number and password. Use them to log in as a Student.',
    });
    return;
  }

  const dept = document.getElementById('reg-dept-staff').value;
  const designation = document.getElementById('reg-designation').value.trim();
  const joinDate = DB.normalizeDateValue(document.getElementById('reg-join-date').value);
  const qualification = document.getElementById('reg-qualification').value.trim();
  const subjectsRaw = document.getElementById('reg-subjects').value.trim();
  const subjects = subjectsRaw ? subjectsRaw.split(',').map(s => s.trim()).filter(Boolean) : [];
  const username = generateStaffUsername(fname, lname, email) || `staff${DB.nextId(DB.KEYS.staff)}`;

  if (!dept) { showError('Please select a department.'); return; }
  if (!designation) { showError('Please enter designation.'); return; }
  if (!joinDate) { showError('Please enter a valid join date (YYYY-MM-DD or DD/MM/YYYY).'); return; }
  if (!qualification) { showError('Please enter qualification.'); return; }
  if (users.some(u => u.username === username)) { showError('Generated staff username already exists. Please change the name or email.'); return; }

  const staff = {
    id: DB.nextId(DB.KEYS.staff),
    name: fullName,
    email,
    phone,
    department: dept,
    designation,
    subjects,
    joinDate,
    qualification,
    dob,
    address,
    gender,
    bloodGroup: blood || 'Not Specified',
    status: 'active',
  };
  DB.push(DB.KEYS.staff, staff);

  const user = {
    id: DB.nextId(DB.KEYS.users),
    username,
    password,
    role: 'staff',
    staffId: staff.id,
    name: fullName,
    email,
  };
  DB.push(DB.KEYS.users, user);
  _seedNewStaffAttendance(staff);

  displaySuccess({
    title: 'Staff Name',
    valueHeading: 'Username',
    value: username,
    metaHeading: 'Designation',
    metaValue: `${designation} • ${dept}`,
    warning: '⚠️ Please note your username and password. Use them to log in as Staff.',
  });
}

function displaySuccess({ title, titleValue, valueHeading, value, metaHeading, metaValue, warning }) {
  document.getElementById('reg-form').style.display = 'none';
  document.getElementById('reg-success').style.display = 'block';
  document.getElementById('reg-credentials').innerHTML = `
    <div style="margin-bottom:12px">
      <div style="font-size:0.75rem;color:var(--text-muted);font-weight:700;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px">${title}</div>
      <div style="font-size:1.1rem;font-weight:700;color:var(--text-primary)">${titleValue}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
      <div>
        <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px">${valueHeading}</div>
        <div style="font-size:1.2rem;font-weight:800;font-family:'Courier New',monospace;color:var(--primary-light)">${value}</div>
      </div>
      <div>
        <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px">${metaHeading}</div>
        <div style="font-size:1rem;font-weight:700;color:var(--secondary)">${metaValue}</div>
      </div>
    </div>
    <div style="background:rgba(255,165,2,0.08);border:1px solid rgba(255,165,2,0.2);border-radius:var(--radius-md);padding:10px 14px;font-size:0.78rem;color:var(--warning)">
      ${warning}
    </div>
  `;
}

function _seedNewStaffAttendance(staff) {
  const totalDays = 22;
  const records = Array.from({ length: totalDays }, (_, idx) => ({ day: idx + 1, status: 'present' }));
  DB.push(DB.KEYS.attendance, {
    id: DB.nextId(DB.KEYS.attendance),
    staffId: staff.id,
    subject: 'Attendance',
    department: staff.department,
    totalClasses: totalDays,
    presentClasses: totalDays,
    records,
    role: 'staff',
  });
}

function _seedNewStudentData(student) {
  const subjectMap = {
    CSE:  ['Data Structures', 'Algorithms', 'DBMS', 'Web Technology', 'Python'],
    ECE:  ['Digital Electronics', 'Signals & Systems', 'VLSI', 'Microprocessors', 'Communication Systems'],
    MBA:  ['Marketing', 'Finance', 'HRM', 'Operations', 'Business Law'],
    AIDS:['Machine Learning', 'AI Ethics', 'Data Mining', 'Natural Language Processing', 'Deep Learning'],
    IT:  ['Networking', 'Cyber Security', 'Cloud Computing', 'Software Engineering', 'Database Systems'],
    AGRI:['Soil Science', 'Crop Production', 'Agricultural Economics', 'Irrigation Systems', 'Agri Biotechnology'],
    BME: ['Biomedical Instrumentation', 'Biomaterials', 'Medical Imaging', 'Rehabilitation Engineering', 'Bioinformatics'],
  };
  const subjects = subjectMap[student.department] || subjectMap.CSE;
  subjects.forEach(subject => {
    DB.push(DB.KEYS.attendance, {
      id:            DB.nextId(DB.KEYS.attendance),
      studentId:     student.id,
      subject,
      department:    student.department,
      totalClasses:  0,
      presentClasses:0,
      records:       [],
    });
  });
}

function showError(msg) {
  const el = document.getElementById('reg-error');
  el.textContent = msg;
  el.classList.add('visible');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const btn = document.getElementById('reg-submit-btn');
  const mode = document.getElementById('reg-type').value || 'student';
  document.getElementById('reg-btn-text').textContent = mode === 'student' ? '🎓 Register Student' : '👩‍🏫 Register Staff';
  btn.disabled = false;
}
