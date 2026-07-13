/* ============================================
   AcademIQ ERP — Departments Page Logic
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
  if (!Dashboard.init('admin')) return;
  loadDepartmentStats();
  loadDepartmentsTable();
});

let allDepartments = [];

function loadDepartmentStats() {
  allDepartments = DB.get(DB.KEYS.departments) || [];
  const staff = DB.get(DB.KEYS.staff) || [];
  const students = DB.get(DB.KEYS.students) || [];

  const totalStaff = allDepartments.reduce((sum, dept) => sum + staff.filter(member => member.department === dept.code).length, 0);
  const totalStudents = allDepartments.reduce((sum, dept) => sum + students.filter(student => student.department === dept.code).length, 0);

  document.getElementById('department-stats').innerHTML = `
    ${renderStatCard('🏛️', allDepartments.length, 'Departments', '', '')}
    ${renderStatCard('👩‍🏫', totalStaff, 'Faculty Assigned', '', '')}
    ${renderStatCard('🎓', totalStudents, 'Department Students', '', '')}
    ${renderStatCard('🧑‍🏫', allDepartments.filter(d => d.hod).length, 'HOD Assigned', '', '')}
  `;
}

function loadDepartmentsTable() {
  const query = (document.getElementById('department-search')?.value || '').trim().toLowerCase();
  const departments = allDepartments.filter(dept => {
    if (!query) return true;
    return [dept.code, dept.name, dept.hod].some(value => String(value || '').toLowerCase().includes(query));
  });

  document.getElementById('department-count').textContent = `(${departments.length})`;
  const tbody = document.getElementById('department-tbody');
  if (!departments.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7">
          <div class="empty-state">
            <div class="empty-icon">🏛️</div>
            <h3>No departments found</h3>
            <p>Try adding a new department or adjust your search.</p>
          </div>
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = departments.map(dept => {
    const staffCount = DB.get(DB.KEYS.staff).filter(member => member.department === dept.code).length;
    const studentCount = DB.getDepartmentStudents(dept.code).length;
    return `
      <tr>
        <td><strong>${dept.code}</strong></td>
        <td>${dept.name}</td>
        <td>${dept.hod || 'Unassigned'}</td>
        <td>${staffCount}</td>
        <td>${studentCount}</td>
        <td><span class="badge badge-primary" style="background:${dept.color};border:none;color:white">${dept.color}</span></td>
        <td>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-secondary btn-sm" onclick="openEditDepartment(${dept.id})">Edit</button>
            <button class="btn-danger btn-sm" onclick="confirmDeleteDepartment(${dept.id})">Delete</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

function openAddDepartment() {
  Modal.open(`
    <div style="display:grid;gap:14px;font-size:0.95rem">
      <label>Department Code<input id="department-code" class="input-field" placeholder="Ex: CSE" maxlength="10" /></label>
      <label>Department Name<input id="department-name" class="input-field" placeholder="Ex: Computer Science & Engineering" /></label>
      <label>Head of Department<input id="department-hod" class="input-field" placeholder="Ex: Dr. Priya Sharma" /></label>
      <label>Department Colour<input id="department-color" type="color" class="input-field" value="#6C63FF" /></label>
    </div>
    <div class="modal-footer">
      <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
      <button class="btn-primary" onclick="saveDepartment()">Create Department</button>
    </div>
  `, 'Create New Department');
}

function openEditDepartment(id) {
  const department = DB.findById(DB.KEYS.departments, id);
  if (!department) return;
  Modal.open(`
    <div style="display:grid;gap:14px;font-size:0.95rem">
      <label>Department Code<input id="department-code" class="input-field" value="${department.code}" /></label>
      <label>Department Name<input id="department-name" class="input-field" value="${department.name}" /></label>
      <label>Head of Department<input id="department-hod" class="input-field" value="${department.hod || ''}" /></label>
      <label>Department Colour<input id="department-color" type="color" class="input-field" value="${department.color || '#6C63FF'}" /></label>
    </div>
    <div class="modal-footer">
      <button class="btn-secondary" onclick="Modal.close()">Cancel</button>
      <button class="btn-primary" onclick="saveDepartment(${id})">Save Changes</button>
    </div>
  `, `Edit ${department.code}`);
}

function saveDepartment(id) {
  const code = (document.getElementById('department-code')?.value || '').trim().toUpperCase();
  const name = (document.getElementById('department-name')?.value || '').trim();
  const hod = (document.getElementById('department-hod')?.value || '').trim();
  const color = document.getElementById('department-color')?.value || '#6C63FF';

  if (!code) {
    Toast.error('Validation', 'Department code is required.');
    return;
  }
  if (!name) {
    Toast.error('Validation', 'Department name is required.');
    return;
  }

  if (id) {
    const result = DB.updateDepartment(id, { code, name, hod, color });
    if (!result) {
      Toast.error('Update Failed', 'Unable to find the selected department.');
      return;
    }
    if (result.error === 'duplicate') {
      Toast.error('Validation', 'A department with this code already exists.');
      return;
    }
    Toast.success('Saved', `${name} has been updated.`);
  } else {
    const existing = DB.get(DB.KEYS.departments).find(dept => dept.code === code);
    if (existing) {
      Toast.error('Validation', 'A department with this code already exists.');
      return;
    }

    const newDepartment = {
      id: DB.nextId(DB.KEYS.departments),
      code,
      name,
      hod,
      students: 0,
      color,
    };
    DB.push(DB.KEYS.departments, newDepartment);
    Toast.success('Created', `${name} has been added.`);
  }

  Modal.close();
  loadDepartmentStats();
  loadDepartmentsTable();
}

function confirmDeleteDepartment(id) {
  const department = DB.findById(DB.KEYS.departments, id);
  if (!department) return;
  Modal.confirm(`Delete the ${department.name} department? This cannot be undone.`, () => {
    DB.remove(DB.KEYS.departments, id);
    loadDepartmentStats();
    loadDepartmentsTable();
    Toast.success('Deleted', `${department.name} has been removed.`);
  });
}
