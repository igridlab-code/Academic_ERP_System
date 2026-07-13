/* ============================================
   AcademIQ ERP — Recycle Bin Management
   ============================================ */

let deletedRecords = [];

document.addEventListener('DOMContentLoaded', () => {
  if (!Dashboard.init('admin')) return;
  loadDeletedRecords();
  renderRecycleStats();
});

function loadDeletedRecords() {
  deletedRecords = DB.getDeletedProfiles();
  renderRecycleSummary();
  renderRecycleTable(deletedRecords);
}

function renderRecycleStats() {
  const total = DB.getDeletedProfiles().length;
  const students = DB.getDeletedProfiles().filter(r => r.role === 'student').length;
  const staff = DB.getDeletedProfiles().filter(r => r.role === 'staff').length;
  document.getElementById('recycle-stats').innerHTML = `
    ${renderStatCard('🗑️', total, 'Deleted Profiles', '', '')}
    ${renderStatCard('🎓', students, 'Deleted Students', '', '')}
    ${renderStatCard('👩‍🏫', staff, 'Deleted Staff', '', '')}
    ${renderStatCard('⏳', total ? 'Recoverable' : 'Clean', '', '', '')}
  `;
}

function renderRecycleSummary() {
  const total = deletedRecords.length;
  const students = deletedRecords.filter(r => r.role === 'student').length;
  const staff = deletedRecords.filter(r => r.role === 'staff').length;
  document.getElementById('recycle-summary').textContent = `${total} records found · ${students} students · ${staff} staff profiles`;
}

function renderRecycleTable(data) {
  const tbody = document.getElementById('recycle-tbody');
  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="padding:24px;color:var(--text-muted)">No deleted records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = data.map(record => {
    const name = record.data?.name || record.data?.fullName || 'Unknown';
    const idValue = record.role === 'student' ? record.data?.rollNo || record.profileId : record.data?.employeeId || record.profileId;
    const department = record.data?.department || '—';
    const deletedAt = formatDate(record.deletedAt);
    return `
      <tr>
        <td>${record.role === 'student' ? 'Student' : 'Staff'}</td>
        <td>${name}</td>
        <td><code style="font-size:0.82rem;color:var(--primary-light)">${idValue}</code></td>
        <td>${department}</td>
        <td>${deletedAt}</td>
        <td>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-secondary btn-sm" onclick="restoreDeletedRecord('${record.id}')">Restore</button>
            <button class="btn-danger btn-sm" onclick="confirmPermanentlyDelete('${record.id}')">Delete Permanently</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

function filterDeletedRecords() {
  const query = document.getElementById('recycle-search')?.value.trim().toLowerCase() || '';
  const role = document.getElementById('recycle-role-filter')?.value || '';

  const filtered = deletedRecords.filter(record => {
    const name = record.data?.name || '';
    const rollNo = record.data?.rollNo || '';
    const email = record.data?.email || '';
    const searchable = `${name} ${rollNo} ${email} ${record.role}`.toLowerCase();
    const matchesQuery = !query || searchable.includes(query);
    const matchesRole = !role || record.role === role;
    return matchesQuery && matchesRole;
  });

  renderRecycleTable(filtered);
}

function restoreDeletedRecord(id) {
  Modal.confirm('Restore this profile to the active database?', () => {
    const restored = DB.restoreDeletedProfile(id);
    if (!restored) {
      Toast.error('Restore Failed', 'Record not found or already restored.');
      return;
    }
    loadDeletedRecords();
    renderRecycleStats();
    Toast.success('Restored', 'Profile has been restored successfully.');
  });
}

function confirmPermanentlyDelete(id) {
  const record = DB.getDeletedProfile(id);
  if (!record) return;
  const name = record.data?.name || 'record';
  Modal.confirm(`Permanently delete <strong>${name}</strong>? This cannot be undone.`, () => {
    DB.permanentlyDeleteDeletedProfile(id);
    loadDeletedRecords();
    renderRecycleStats();
    Toast.success('Deleted', 'Profile record removed permanently.');
  });
}
