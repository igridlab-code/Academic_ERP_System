/* ============================================
   AcademIQ ERP — Data Layer & Seed Data
   All data stored in localStorage
   ============================================ */

function getApiUrl(endpoint) {
  const savedUrl = localStorage.getItem('aq_backend_url');
  if (savedUrl) {
    return savedUrl.replace(/\/$/, '') + endpoint;
  }

  const isLocalDev = window.location.port && window.location.port !== '8080';
  const baseUrl = isLocalDev ? 'http://localhost:8080' : '';
  return baseUrl + endpoint;
}

function setApiBaseUrl(url) {
  const normalizedUrl = (url || '').trim();
  if (!normalizedUrl) {
    localStorage.removeItem('aq_backend_url');
    return '';
  }
  localStorage.setItem('aq_backend_url', normalizedUrl);
  return normalizedUrl;
}

if (typeof window !== 'undefined') {
  window.getApiUrl = getApiUrl;
  window.setApiBaseUrl = setApiBaseUrl;
}

const DB = {
  // ---- KEYS ----
  KEYS: {
    users:      'aq_users',
    students:   'aq_students',
    staff:      'aq_staff',
    departments:'aq_departments',
    attendance: 'aq_attendance',
    marks:      'aq_marks',
    timetable:  'aq_timetable',
    notices:    'aq_notices',
    settings:   'aq_settings',
    session:    'aq_session',
    initialized:'aq_initialized',
    deletedProfiles:'aq_deleted_profiles',
  },

  _isApplyingRemoteState: false,
  _syncTimer: null,
  _syncInFlight: false,

  _getSyncableKeys() {
    return [
      this.KEYS.users,
      this.KEYS.students,
      this.KEYS.staff,
      this.KEYS.departments,
      this.KEYS.attendance,
      this.KEYS.marks,
      this.KEYS.timetable,
      this.KEYS.notices,
      this.KEYS.settings,
      this.KEYS.session,
      this.KEYS.initialized,
      this.KEYS.deletedProfiles,
    ];
  },

  _buildSnapshot() {
    const snapshot = {};
    this._getSyncableKeys().forEach(key => {
      if (key === this.KEYS.timetable) {
        snapshot[key] = this.getObj(key);
      } else if (key === this.KEYS.settings || key === this.KEYS.session) {
        snapshot[key] = this.getObj(key);
      } else {
        snapshot[key] = this.get(key);
      }
    });
    snapshot.updatedAt = new Date().toISOString();
    return snapshot;
  },

  _normalizeSnapshot(snapshot) {
    const normalized = {};
    this._getSyncableKeys().forEach(key => {
      const rawValue = snapshot && Object.prototype.hasOwnProperty.call(snapshot, key) ? snapshot[key] : null;
      if (key === this.KEYS.timetable) {
        normalized[key] = rawValue && typeof rawValue === 'object' ? rawValue : this.getObj(key);
      } else if (key === this.KEYS.settings || key === this.KEYS.session) {
        normalized[key] = rawValue && typeof rawValue === 'object' ? rawValue : this.getObj(key);
      } else if (Array.isArray(rawValue)) {
        normalized[key] = rawValue;
      } else {
        normalized[key] = [];
      }
    });
    normalized.updatedAt = snapshot && snapshot.updatedAt ? snapshot.updatedAt : new Date().toISOString();
    return normalized;
  },

  _persistSnapshot(snapshot) {
    const normalized = this._normalizeSnapshot(snapshot);
    this._isApplyingRemoteState = true;
    try {
      this._getSyncableKeys().forEach(key => {
        if (key === this.KEYS.initialized) {
          localStorage.setItem(key, normalized[key] ? 'true' : 'false');
        } else {
          localStorage.setItem(key, JSON.stringify(normalized[key]));
        }
      });
    } finally {
      this._isApplyingRemoteState = false;
    }
  },

  queueSync() {
    if (this._syncInFlight || this._isApplyingRemoteState) return;
    if (this._syncTimer) return;

    const schedule = typeof window !== 'undefined' && typeof window.setTimeout === 'function'
      ? window.setTimeout.bind(window)
      : setTimeout;

    this._syncTimer = schedule(() => {
      this._syncTimer = null;
      void this.syncToBackend();
    }, 250);
  },

  async syncToBackend() {
    if (typeof fetch !== 'function') return false;
    if (this._syncInFlight || this._isApplyingRemoteState) return false;

    this._syncInFlight = true;
    try {
      const response = await fetch(getApiUrl('/api/db/sync'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this._buildSnapshot()),
      });

      if (!response.ok) {
        throw new Error(`Sync failed with status ${response.status}`);
      }
      return true;
    } catch (error) {
      console.warn('[AcademIQ] Remote DB sync failed.', error);
      return false;
    } finally {
      this._syncInFlight = false;
    }
  },

  async syncFromBackend() {
    if (typeof fetch !== 'function') return false;
    if (this._syncInFlight || this._isApplyingRemoteState) return false;

    this._syncInFlight = true;
    try {
      const response = await fetch(getApiUrl('/api/db/get_all'));
      if (!response.ok) {
        throw new Error(`Fetch failed with status ${response.status}`);
      }

      const data = await response.json();
      const payload = data && typeof data === 'object' && data.data && typeof data.data === 'object' ? data.data : data;
      if (!payload || typeof payload !== 'object') {
        return false;
      }

      this._persistSnapshot(payload);
      return true;
    } catch (error) {
      console.warn('[AcademIQ] Could not load remote DB state.', error);
      return false;
    } finally {
      this._syncInFlight = false;
    }
  },

  initializeBackendSync() {
    const initialSync = async () => {
      const loaded = await this.syncFromBackend();
      if (!loaded) {
        const initialized = localStorage.getItem(this.KEYS.initialized);
        if (!initialized) {
          this.seedAll();
        }
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { void this.syncToBackend(); });
    }

    void initialSync();
  },

  // ---- GENERIC CRUD ----
  get(key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; }
    catch { return []; }
  },
  getObj(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch { return {}; }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    if (!this._isApplyingRemoteState) {
      this.queueSync();
    }
  },
  push(key, item) {
    const arr = this.get(key);
    arr.push(item);
    this.set(key, arr);
    return item;
  },
  update(key, id, updates) {
    const arr = this.get(key);
    const idx = arr.findIndex(x => x.id === id);
    if (idx === -1) return null;
    arr[idx] = { ...arr[idx], ...updates };
    this.set(key, arr);
    return arr[idx];
  },
  updateDepartment(id, updates) {
    const department = this.findById(this.KEYS.departments, id);
    if (!department) return null;

    const oldCode = department.code;
    const newCode = typeof updates.code === 'string' ? updates.code.trim().toUpperCase() : oldCode;
    const normalizedUpdates = { ...updates, code: newCode };

    if (newCode && newCode !== oldCode) {
      const existing = this.findDepartmentByCode(newCode);
      if (existing && existing.id !== id) return { error: 'duplicate' };
    }

    const updated = this.update(this.KEYS.departments, id, normalizedUpdates);
    if (updated && newCode !== oldCode) {
      this._cascadeDepartmentCodeChange(oldCode, newCode);
    }
    return updated;
  },
  updateTimetable(updates) {
    const timetable = this.getObj(this.KEYS.timetable);
    const merged = { ...timetable, ...updates };
    this.set(this.KEYS.timetable, merged);
    return merged;
  },
  _cascadeDepartmentCodeChange(oldCode, newCode) {
    const updateArrayRecords = (key, field) => {
      const records = this.get(key).map(record =>
        record[field] === oldCode ? { ...record, [field]: newCode } : record
      );
      this.set(key, records);
    };

    updateArrayRecords(this.KEYS.staff, 'department');
    updateArrayRecords(this.KEYS.students, 'department');
    updateArrayRecords(this.KEYS.attendance, 'department');
    updateArrayRecords(this.KEYS.marks, 'department');

    const timetable = this.getObj(this.KEYS.timetable);
    if (timetable.departments && Object.prototype.hasOwnProperty.call(timetable.departments, oldCode)) {
      timetable.departments[newCode] = timetable.departments[oldCode];
      delete timetable.departments[oldCode];
      this.set(this.KEYS.timetable, timetable);
    }
  },
  remove(key, id) {
    const arr = this.get(key).filter(x => x.id !== id);
    this.set(key, arr);
  },
  findById(key, id) {
    return this.get(key).find(x => x.id === id) || null;
  },
  findDepartmentByCode(code) {
    return this.get(this.KEYS.departments).find(dep => dep.code === code) || null;
  },
  isBreakSlot(subject) {
    const breaks = ['BREAK','LUNCH','TEA BREAK','AFTERNOON BREAK'];
    return typeof subject === 'string' && breaks.includes(subject);
  },
  getBreakLabel(subject) {
    const breakLabels = {
      BREAK: 'Tea Break',
      LUNCH: 'Lunch Break',
      'TEA BREAK': 'Tea Break',
      'AFTERNOON BREAK': 'Afternoon Break',
    };
    return breakLabels[subject] || '';
  },
  isFixedBreakTime(time) {
    const fixedBreaks = {
      '10:50-11:00': 'BREAK',
      '12:45-13:30': 'LUNCH',
      '15:10-15:20': 'AFTERNOON BREAK',
    };
    return typeof time === 'string' && Object.prototype.hasOwnProperty.call(fixedBreaks, time);
  },
  getFixedBreakTypeForTime(time) {
    const fixedBreaks = {
      '10:50-11:00': 'BREAK',
      '12:45-13:30': 'LUNCH',
      '15:10-15:20': 'AFTERNOON BREAK',
    };
    return fixedBreaks[time] || '';
  },
  pushDeletedProfile(item) {
    const deleted = this.get(this.KEYS.deletedProfiles);
    deleted.push(item);
    this.set(this.KEYS.deletedProfiles, deleted);
    return item;
  },
  getDeletedProfiles() {
    return this.get(this.KEYS.deletedProfiles).sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
  },
  getDeletedProfile(id) {
    return this.get(this.KEYS.deletedProfiles).find(item => item.id === id) || null;
  },
  restoreDeletedProfile(id) {
    const record = this.getDeletedProfile(id);
    if (!record) return null;
    if (record.role === 'student') {
      if (!this.findById(this.KEYS.students, record.profileId)) {
        this.push(this.KEYS.students, record.data);
      }
      (record.users || []).forEach(user => {
        if (!this.findById(this.KEYS.users, user.id)) this.push(this.KEYS.users, user);
      });
      (record.attendance || []).forEach(att => {
        if (!this.findById(this.KEYS.attendance, att.id)) this.push(this.KEYS.attendance, att);
      });
      (record.marks || []).forEach(mark => {
        if (!this.findById(this.KEYS.marks, mark.id)) this.push(this.KEYS.marks, mark);
      });
    } else if (record.role === 'staff') {
      if (!this.findById(this.KEYS.staff, record.profileId)) {
        this.push(this.KEYS.staff, record.data);
      }
      (record.users || []).forEach(user => {
        if (!this.findById(this.KEYS.users, user.id)) this.push(this.KEYS.users, user);
      });
      (record.attendance || []).forEach(att => {
        if (!this.findById(this.KEYS.attendance, att.id)) this.push(this.KEYS.attendance, att);
      });
    } else {
      if (record.data && !this.findById(this.KEYS[`${record.role}s`], record.profileId)) {
        this.push(this.KEYS[`${record.role}s`], record.data);
      }
    }

    const remaining = this.get(this.KEYS.deletedProfiles).filter(item => item.id !== id);
    this.set(this.KEYS.deletedProfiles, remaining);
    return record;
  },
  permanentlyDeleteDeletedProfile(id) {
    const deleted = this.get(this.KEYS.deletedProfiles).filter(item => item.id !== id);
    this.set(this.KEYS.deletedProfiles, deleted);
    return true;
  },
  nextId(key) {
    const arr = this.get(key);
    return arr.length > 0 ? Math.max(...arr.map(x => x.id || 0)) + 1 : 1;
  },

  // ---- SEED ----
  seedAll() {
    const initialized = localStorage.getItem(this.KEYS.initialized);
    if (!initialized) {
      this._seedDepartments();
      this._seedUsers();
      this._seedStaff();
      this._seedStudents();
      this._seedTimetable();
      this._seedNotices();
      this._seedAttendance();
      this._seedMarks();
      localStorage.setItem(this.KEYS.initialized, 'true');
      this.queueSync();
      console.log('[AcademIQ] Database seeded.');
      return;
    }

    this._ensureDepartments();
    this._ensureStudents();
    this._ensureStaff();
    this._ensureStudentUsers();
    this._ensureStaffUsers();
    this._patchProfileEmails();
    this._patchFacultyStatusFields();
    this._restoreDemoAccounts();
    this._patchAttendanceRecords();
  },

  _patchStudentEmails() {
    const users = this.get(this.KEYS.users);
    let updated = false;
    const patched = users.map(user => {
      if (user.role === 'student' && !user.email && user.studentId) {
        const student = this.findById(this.KEYS.students, user.studentId);
        if (student && student.email) {
          updated = true;
          return { ...user, email: student.email };
        }
      }
      return user;
    });
    if (updated) {
      this.set(this.KEYS.users, patched);
      console.log('[AcademIQ] Patched missing student emails in user records.');
    }
  },

  _patchProfileEmails() {
    const users = this.get(this.KEYS.users);
    let updated = false;
    const patched = users.map(user => {
      if (!user.email) {
        if (user.role === 'student' && user.studentId) {
          const student = this.findById(this.KEYS.students, user.studentId);
          if (student && student.email) {
            updated = true;
            return { ...user, email: student.email };
          }
        }
        if (user.role === 'staff' && user.staffId) {
          const staff = this.findById(this.KEYS.staff, user.staffId);
          if (staff && staff.email) {
            updated = true;
            return { ...user, email: staff.email };
          }
        }
      }
      return user;
    });
    if (updated) {
      this.set(this.KEYS.users, patched);
      console.log('[AcademIQ] Patched missing profile emails in user records.');
    }
  },

  _patchFacultyStatusFields() {
    const staff = this.get(this.KEYS.staff);
    let updated = false;
    const patched = staff.map(member => {
      const currentActivityType = member.currentActivityType || 'free';
      const currentActivityNote = member.currentActivityNote || '';
      const lastStatusUpdate = member.lastStatusUpdate || new Date().toISOString();
      if (member.currentActivityType !== currentActivityType || member.currentActivityNote !== currentActivityNote || member.lastStatusUpdate !== lastStatusUpdate) {
        updated = true;
        return { ...member, currentActivityType, currentActivityNote, lastStatusUpdate };
      }
      return member;
    });
    if (updated) {
      this.set(this.KEYS.staff, patched);
      console.log('[AcademIQ] Patched missing faculty status metadata.');
    }
  },

  _patchAttendanceRecords() {
    const attendance = this.get(this.KEYS.attendance);
    if (!attendance.length) return;

    let updated = false;
    const patched = attendance.map(record => {
      if (!record.role) {
        updated = true;
        return {
          ...record,
          role: record.studentId ? 'student' : record.staffId ? 'staff' : 'student',
        };
      }
      return record;
    });
    if (updated) {
      this.set(this.KEYS.attendance, patched);
      console.log('[AcademIQ] Patched missing attendance roles.');
    }

    const hasStaffRecords = patched.some(record => record.role === 'staff');
    if (!hasStaffRecords) {
      const staff = this.get(this.KEYS.staff);
      const staffRecords = staff.map(member => {
        const totalDays = 22;
        const presentDays = Math.floor(Math.random() * 5) + 17;
        const records = Array.from({ length: totalDays }, (_, idx) => ({ day: idx + 1, status: idx < presentDays ? 'present' : 'absent' }));
        return {
          id: this.nextId(this.KEYS.attendance),
          staffId: member.id,
          subject: 'Attendance',
          department: member.department,
          totalClasses: totalDays,
          presentClasses: records.filter(r => r.status === 'present').length,
          records,
          role: 'staff',
        };
      });
      this.set(this.KEYS.attendance, patched.concat(staffRecords));
      console.log('[AcademIQ] Added missing staff attendance records.');
    }
  },

  _restoreDemoAccounts() {
    const users = this.get(this.KEYS.users);
    const defaults = [
      { username: 'admin', role: 'admin', password: 'admin123', email: 'admin@academiq.edu' },
      { username: 'priya.sharma', role: 'staff', password: 'staff123', email: 'priya.sharma@academiq.edu' },
      { username: 'rajesh.kumar', role: 'staff', password: 'staff123', email: 'rajesh.kumar@academiq.edu' },
      { username: 'anita.verma', role: 'staff', password: 'staff123', email: 'anita.verma@academiq.edu' },
      { username: 'mohan.das', role: 'staff', password: 'staff123', email: 'mohan.das@academiq.edu' },
      { username: 'sunita.rao', role: 'staff', password: 'staff123', email: 'sunita.rao@academiq.edu' },
      { username: 'CSE001', role: 'student', password: 'student123', email: 'aarav@student.edu' },
    ];
    let updated = false;
    const patched = users.map(user => {
      const def = defaults.find(d => d.username === user.username && d.role === user.role);
      if (!def) return user;
      if (user.password !== def.password || user.email !== def.email) {
        updated = true;
        return { ...user, password: def.password, email: def.email };
      }
      return user;
    });
    if (updated) {
      this.set(this.KEYS.users, patched);
      console.log('[AcademIQ] Restored demo account credentials.');
    }
  },

  _seedDepartments() {
    const deps = [
      { id: 1, code: 'CSE', name: 'Computer Science & Engineering', hod: 'Dr. Priya Sharma', students: 0, color: '#6C63FF' },
      { id: 2, code: 'ECE', name: 'Electronics & Communication Engg', hod: 'Dr. Rajesh Kumar', students: 0, color: '#00D4AA' },
      { id: 3, code: 'MBA', name: 'Master of Business Administration', hod: 'Dr. Anita Verma', students: 0, color: '#FF6B9D' },
      { id: 4, code: 'AIDS', name: 'Artificial Intelligence & Data Science', hod: 'Dr. Suresh Pillai', students: 0, color: '#FFA502' },
      { id: 5, code: 'IT', name: 'Information Technology', hod: 'Dr. Lakshmi Nair', students: 0, color: '#54A0FF' },
      { id: 6, code: 'AGRI', name: 'Agriculture Engineering', hod: 'Dr. Sonia Kapoor', students: 0, color: '#9B59B6' },
      { id: 7, code: 'BME', name: 'Biomedical Engineering', hod: 'Dr. Mohan Das', students: 0, color: '#2ECC71' },
    ];
    this.set(this.KEYS.departments, deps);
  },

  _seedUsers() {
    const users = [
      // Admin
      { id: 1, username: 'admin', password: 'admin123', role: 'admin', name: 'System Administrator', email: 'admin@academiq.edu' },
      // Staff logins
      { id: 2, username: 'priya.sharma', password: 'staff123', role: 'staff', staffId: 1, name: 'Dr. Priya Sharma', email: 'priya.sharma@academiq.edu' },
      { id: 3, username: 'rajesh.kumar', password: 'staff123', role: 'staff', staffId: 2, name: 'Dr. Rajesh Kumar', email: 'rajesh.kumar@academiq.edu' },
      { id: 4, username: 'anita.verma', password: 'staff123', role: 'staff', staffId: 3, name: 'Dr. Anita Verma', email: 'anita.verma@academiq.edu' },
      { id: 5, username: 'mohan.das', password: 'staff123', role: 'staff', staffId: 4, name: 'Mr. Mohan Das', email: 'mohan.das@academiq.edu' },
      { id: 6, username: 'sunita.rao', password: 'staff123', role: 'staff', staffId: 5, name: 'Ms. Sunita Rao', email: 'sunita.rao@academiq.edu' },
      { id: 7, username: 'suresh.pillai', password: 'staff123', role: 'staff', staffId: 6, name: 'Dr. Suresh Pillai', email: 'suresh.pillai@academiq.edu' },
      { id: 8, username: 'lakshmi.nair', password: 'staff123', role: 'staff', staffId: 7, name: 'Dr. Lakshmi Nair', email: 'lakshmi.nair@academiq.edu' },
      { id: 9, username: 'sonia.kapoor', password: 'staff123', role: 'staff', staffId: 8, name: 'Dr. Sonia Kapoor', email: 'sonia.kapoor@academiq.edu' },
      { id: 10, username: 'mohan.das2', password: 'staff123', role: 'staff', staffId: 9, name: 'Dr. Mohan Das', email: 'mohan.das2@academiq.edu' },
      // Student logins (roll number as username)
      { id: 20, username: 'AIDS001', password: 'student123', role: 'student', studentId: 11, name: 'Aanya Joshi', email: 'aanya.joshi@student.edu' },
      { id: 21, username: 'AIDS002', password: 'student123', role: 'student', studentId: 12, name: 'Kabir Mehta', email: 'kabir.mehta@student.edu' },
      { id: 22, username: 'IT001', password: 'student123', role: 'student', studentId: 13, name: 'Nina Ramesh', email: 'nina.ramesh@student.edu' },
      { id: 23, username: 'IT002', password: 'student123', role: 'student', studentId: 14, name: 'Aditya Singh', email: 'aditya.singh@student.edu' },
      { id: 24, username: 'AGRI001', password: 'student123', role: 'student', studentId: 15, name: 'Aditi Patel', email: 'aditi.patel@student.edu' },
      { id: 25, username: 'AGRI002', password: 'student123', role: 'student', studentId: 16, name: 'Rohit Kumar', email: 'rohit.kumar@student.edu' },
      { id: 26, username: 'BME001', password: 'student123', role: 'student', studentId: 17, name: 'Sara Thomas', email: 'sara.thomas@student.edu' },
      { id: 27, username: 'BME002', password: 'student123', role: 'student', studentId: 18, name: 'Vivek Sharma', email: 'vivek.sharma@student.edu' },
      { id: 11, username: 'CSE002', password: 'student123', role: 'student', studentId: 2, name: 'Diya Kapoor', email: 'diya@student.edu' },
      { id: 12, username: 'CSE003', password: 'student123', role: 'student', studentId: 3, name: 'Rohan Singh', email: 'rohan@student.edu' },
      { id: 13, username: 'ECE001', password: 'student123', role: 'student', studentId: 4, name: 'Sneha Patel', email: 'sneha@student.edu' },
      { id: 14, username: 'ECE002', password: 'student123', role: 'student', studentId: 5, name: 'Arjun Nair', email: 'arjun@student.edu' },
      { id: 15, username: 'MBA001', password: 'student123', role: 'student', studentId: 6, name: 'Priya Reddy', email: 'priya.r@student.edu' },
      { id: 16, username: 'CSE004', password: 'student123', role: 'student', studentId: 7, name: 'Karthik Iyer', email: 'karthik@student.edu' },
      { id: 17, username: 'ECE003', password: 'student123', role: 'student', studentId: 8, name: 'Ananya Sharma', email: 'ananya@student.edu' },
      { id: 18, username: 'MBA002', password: 'student123', role: 'student', studentId: 9, name: 'Vikram Gupta', email: 'vikram@student.edu' },
      { id: 19, username: 'CSE005', password: 'student123', role: 'student', studentId: 10, name: 'Kavya Menon', email: 'kavya@student.edu' },
    ];
    this.set(this.KEYS.users, users);
  },

  _seedStaff() {
    const staff = [
      { id: 1, name: 'Dr. Priya Sharma', email: 'priya.sharma@academiq.edu', phone: '9876543210', department: 'CSE', designation: 'Associate Professor', subjects: ['Data Structures', 'Algorithms', 'DBMS'], joinDate: '2018-06-01', qualification: 'Ph.D Computer Science', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
      { id: 2, name: 'Dr. Rajesh Kumar', email: 'rajesh.kumar@academiq.edu', phone: '9876543211', department: 'ECE', designation: 'Professor', subjects: ['Digital Electronics', 'Signals & Systems', 'VLSI'], joinDate: '2015-07-15', qualification: 'Ph.D Electronics', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
      { id: 3, name: 'Dr. Anita Verma', email: 'anita.verma@academiq.edu', phone: '9876543212', department: 'MBA', designation: 'Professor', subjects: ['Marketing', 'Finance', 'HRM'], joinDate: '2016-08-01', qualification: 'Ph.D Management', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
      { id: 4, name: 'Mr. Mohan Das', email: 'mohan.das@academiq.edu', phone: '9876543213', department: 'CSE', designation: 'Assistant Professor', subjects: ['Programming in C', 'Web Technology', 'Python'], joinDate: '2020-01-10', qualification: 'M.Tech', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
      { id: 5, name: 'Ms. Sunita Rao', email: 'sunita.rao@academiq.edu', phone: '9876543214', department: 'ECE', designation: 'Assistant Professor', subjects: ['Circuit Theory', 'Microprocessors', 'Communication Systems'], joinDate: '2021-06-15', qualification: 'M.E Electronics', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
      { id: 6, name: 'Dr. Suresh Pillai', email: 'suresh.pillai@academiq.edu', phone: '9876543215', department: 'AIDS', designation: 'Professor', subjects: ['Machine Learning', 'AI Ethics', 'Data Mining'], joinDate: '2019-03-01', qualification: 'Ph.D Artificial Intelligence', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
      { id: 7, name: 'Dr. Lakshmi Nair', email: 'lakshmi.nair@academiq.edu', phone: '9876543216', department: 'IT', designation: 'Associate Professor', subjects: ['Networking', 'Cyber Security', 'Cloud Computing'], joinDate: '2020-07-05', qualification: 'Ph.D Information Technology', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
      { id: 8, name: 'Dr. Sonia Kapoor', email: 'sonia.kapoor@academiq.edu', phone: '9876543217', department: 'AGRI', designation: 'Assistant Professor', subjects: ['Soil Science', 'Crop Production', 'Irrigation Systems'], joinDate: '2021-02-18', qualification: 'Ph.D Agricultural Science', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
      { id: 9, name: 'Dr. Mohan Das', email: 'mohan.das2@academiq.edu', phone: '9876543218', department: 'BME', designation: 'Associate Professor', subjects: ['Medical Imaging', 'Bioinformatics', 'Biomedical Instrumentation'], joinDate: '2018-10-28', qualification: 'Ph.D Biomedical Engineering', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString() },
    ];
    this.set(this.KEYS.staff, staff);
  },

  _seedStudents() {
    const students = [
      { id: 1,  rollNo: 'CSE001', name: 'Aarav Mehta',    email: 'aarav@student.edu',   phone: '9900001001', department: 'CSE', year: '2', dob: '2003-04-12', address: '12 MG Road, Bangalore', gender: 'Male',   bloodGroup: 'O+', parentName: 'Suresh Mehta',    parentPhone: '9900002001', admissionDate: '2023-06-01', status: 'active' },
      { id: 2,  rollNo: 'CSE002', name: 'Diya Kapoor',    email: 'diya@student.edu',    phone: '9900001002', department: 'CSE', year: '2', dob: '2003-07-22', address: '45 Park Street, Mumbai', gender: 'Female', bloodGroup: 'A+', parentName: 'Rakesh Kapoor',   parentPhone: '9900002002', admissionDate: '2023-06-01', status: 'active' },
      { id: 3,  rollNo: 'CSE003', name: 'Rohan Singh',    email: 'rohan@student.edu',   phone: '9900001003', department: 'CSE', year: '2', dob: '2003-02-14', address: '78 Civil Lines, Delhi',  gender: 'Male',   bloodGroup: 'B+', parentName: 'Vikram Singh',    parentPhone: '9900002003', admissionDate: '2023-06-01', status: 'active' },
      { id: 4,  rollNo: 'ECE001', name: 'Sneha Patel',    email: 'sneha@student.edu',   phone: '9900001004', department: 'ECE', year: '3', dob: '2002-11-05', address: '23 Paldi, Ahmedabad',    gender: 'Female', bloodGroup: 'AB+',parentName: 'Nilesh Patel',    parentPhone: '9900002004', admissionDate: '2022-06-01', status: 'active' },
      { id: 5,  rollNo: 'ECE002', name: 'Arjun Nair',     email: 'arjun@student.edu',   phone: '9900001005', department: 'ECE', year: '3', dob: '2002-08-30', address: '56 Vyttila, Kochi',      gender: 'Male',   bloodGroup: 'O-', parentName: 'Rajan Nair',      parentPhone: '9900002005', admissionDate: '2022-06-01', status: 'active' },
      { id: 6,  rollNo: 'MBA001', name: 'Priya Reddy',    email: 'priya.r@student.edu', phone: '9900001006', department: 'MBA', year: '1', dob: '2000-03-18', address: '11 Banjara Hills, Hyd',  gender: 'Female', bloodGroup: 'A+', parentName: 'Krishna Reddy',   parentPhone: '9900002006', admissionDate: '2024-06-01', status: 'active' },
      { id: 7,  rollNo: 'CSE004', name: 'Karthik Iyer',   email: 'karthik@student.edu', phone: '9900001007', department: 'CSE', year: '1', dob: '2005-01-25', address: '89 T Nagar, Chennai',   gender: 'Male',   bloodGroup: 'B-', parentName: 'Venkat Iyer',     parentPhone: '9900002007', admissionDate: '2024-06-01', status: 'active' },
      { id: 8,  rollNo: 'ECE003', name: 'Ananya Sharma',  email: 'ananya@student.edu',  phone: '9900001008', department: 'ECE', year: '1', dob: '2005-06-08', address: '34 Salt Lake, Kolkata',  gender: 'Female', bloodGroup: 'O+', parentName: 'Amit Sharma',     parentPhone: '9900002008', admissionDate: '2024-06-01', status: 'active' },
      { id: 9,  rollNo: 'MBA002', name: 'Vikram Gupta',   email: 'vikram@student.edu',  phone: '9900001009', department: 'MBA', year: '2', dob: '1999-12-10', address: '7 Connaught Place, Delhi',gender: 'Male',   bloodGroup: 'A-', parentName: 'Raj Gupta',       parentPhone: '9900002009', admissionDate: '2023-06-01', status: 'active' },
      { id: 11, rollNo: 'AIDS001', name: 'Aanya Joshi',   email: 'aanya.joshi@student.edu', phone: '9900001011', department: 'AIDS', year: '1', dob: '2005-05-20', address: '12 Anand Nagar, Pune', gender: 'Female', bloodGroup: 'A+', parentName: 'Sunita Joshi', parentPhone: '9900002011', admissionDate: '2024-06-01', status: 'active' },
      { id: 12, rollNo: 'AIDS002', name: 'Kabir Mehta',   email: 'kabir.mehta@student.edu', phone: '9900001012', department: 'AIDS', year: '1', dob: '2005-03-15', address: '8 Vasant Kunj, Delhi', gender: 'Male', bloodGroup: 'B+', parentName: 'Rajesh Mehta', parentPhone: '9900002012', admissionDate: '2024-06-01', status: 'active' },
      { id: 13, rollNo: 'IT001', name: 'Nina Ramesh',   email: 'nina.ramesh@student.edu', phone: '9900001013', department: 'IT', year: '2', dob: '2004-11-12', address: '25 HSR Layout, Bangalore', gender: 'Female', bloodGroup: 'O+', parentName: 'Ramesh Kumar', parentPhone: '9900002013', admissionDate: '2023-06-01', status: 'active' },
      { id: 14, rollNo: 'IT002', name: 'Aditya Singh',  email: 'aditya.singh@student.edu', phone: '9900001014', department: 'IT', year: '2', dob: '2004-09-09', address: '31 Sector 17, Chandigarh', gender: 'Male', bloodGroup: 'A-', parentName: 'Sonia Singh', parentPhone: '9900002014', admissionDate: '2023-06-01', status: 'active' },
      { id: 15, rollNo: 'AGRI001', name: 'Aditi Patel',  email: 'aditi.patel@student.edu', phone: '9900001015', department: 'AGRI', year: '3', dob: '2003-10-05', address: '18 Model Town, Ludhiana', gender: 'Female', bloodGroup: 'B+', parentName: 'Hitesh Patel', parentPhone: '9900002015', admissionDate: '2022-06-01', status: 'active' },
      { id: 16, rollNo: 'AGRI002', name: 'Rohit Kumar',  email: 'rohit.kumar@student.edu', phone: '9900001016', department: 'AGRI', year: '3', dob: '2003-12-21', address: '44 Shivaji Nagar, Pune', gender: 'Male', bloodGroup: 'O-', parentName: 'Sunil Kumar', parentPhone: '9900002016', admissionDate: '2022-06-01', status: 'active' },
      { id: 17, rollNo: 'BME001', name: 'Sara Thomas',  email: 'sara.thomas@student.edu', phone: '9900001017', department: 'BME', year: '2', dob: '2004-05-02', address: '6 Kakkanad, Kochi', gender: 'Female', bloodGroup: 'AB+', parentName: 'Thomas George', parentPhone: '9900002017', admissionDate: '2023-06-01', status: 'active' },
      { id: 18, rollNo: 'BME002', name: 'Vivek Sharma', email: 'vivek.sharma@student.edu', phone: '9900001018', department: 'BME', year: '2', dob: '2004-08-28', address: '17 Raj Nagar, Ghaziabad', gender: 'Male', bloodGroup: 'A+', parentName: 'Mohan Sharma', parentPhone: '9900002018', admissionDate: '2023-06-01', status: 'active' },
    ];
    this.set(this.KEYS.students, students);
  },

  _seedTimetable() {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const times = ['09:00-10:00', '10:00-10:50', '10:50-11:00', '11:00-12:00', '12:00-12:45', '12:45-13:30', '13:30-14:30', '14:30-15:10', '15:10-15:20', '15:20-16:20', '16:20-17:20'];
    const cse = {
      '09:00-10:00': { Monday:'Data Structures', Tuesday:'Algorithms', Wednesday:'DBMS', Thursday:'Web Tech', Friday:'Python' },
      '10:00-10:50': { Monday:'Algorithms', Tuesday:'Data Structures', Wednesday:'Python', Thursday:'DBMS', Friday:'Web Tech' },
      '10:50-11:00': { Monday:'BREAK', Tuesday:'BREAK', Wednesday:'BREAK', Thursday:'BREAK', Friday:'BREAK' },
      '11:00-12:00': { Monday:'DBMS', Tuesday:'Web Tech', Wednesday:'Data Structures', Thursday:'Python', Friday:'Algorithms' },
      '12:00-12:45': { Monday:'Web Tech', Tuesday:'Python', Wednesday:'Algorithms', Thursday:'Web Tech', Friday:'DBMS' },
      '12:45-13:30': { Monday:'LUNCH', Tuesday:'LUNCH', Wednesday:'LUNCH', Thursday:'LUNCH', Friday:'LUNCH' },
      '13:30-14:30': { Monday:'Lab', Tuesday:'Lab', Wednesday:'DBMS Lab', Thursday:'Project', Friday:'Seminar' },
      '14:30-15:10': { Monday:'Lab', Tuesday:'Lab', Wednesday:'DBMS Lab', Thursday:'Project', Friday:'Seminar' },
      '15:10-15:20': { Monday:'AFTERNOON BREAK', Tuesday:'AFTERNOON BREAK', Wednesday:'AFTERNOON BREAK', Thursday:'AFTERNOON BREAK', Friday:'AFTERNOON BREAK' },
      '15:20-16:20': { Monday:'Seminar', Tuesday:'Project', Wednesday:'Lab', Thursday:'Seminar', Friday:'Project' },
      '16:20-17:20': { Monday:'Workshop', Tuesday:'Workshop', Wednesday:'Project', Thursday:'Workshop', Friday:'Case Study' },
    };
    const ece = {
      '09:00-10:00': { Monday:'Digital Electronics', Tuesday:'Signals', Wednesday:'VLSI', Thursday:'Microprocessors', Friday:'Communication Systems' },
      '10:00-10:50': { Monday:'Signals', Tuesday:'Digital Electronics', Wednesday:'Communication Systems', Thursday:'VLSI', Friday:'Microprocessors' },
      '10:50-11:00': { Monday:'BREAK', Tuesday:'BREAK', Wednesday:'BREAK', Thursday:'BREAK', Friday:'BREAK' },
      '11:00-12:00': { Monday:'VLSI', Tuesday:'Microprocessors', Wednesday:'Signals', Thursday:'Communication Systems', Friday:'Digital Electronics' },
      '12:00-12:45': { Monday:'Microprocessors', Tuesday:'Communication Systems', Wednesday:'Digital Electronics', Thursday:'Signals', Friday:'VLSI' },
      '12:45-13:30': { Monday:'LUNCH', Tuesday:'LUNCH', Wednesday:'LUNCH', Thursday:'LUNCH', Friday:'LUNCH' },
      '13:30-14:30': { Monday:'Electronics Lab', Tuesday:'Electronics Lab', Wednesday:'Project', Thursday:'Seminar', Friday:'Workshop' },
      '14:30-15:10': { Monday:'Electronics Lab', Tuesday:'Electronics Lab', Wednesday:'Project', Thursday:'Seminar', Friday:'Workshop' },
      '15:10-15:20': { Monday:'AFTERNOON BREAK', Tuesday:'AFTERNOON BREAK', Wednesday:'AFTERNOON BREAK', Thursday:'AFTERNOON BREAK', Friday:'AFTERNOON BREAK' },
      '15:20-16:20': { Monday:'Workshop', Tuesday:'Electronics Lab', Wednesday:'Seminar', Thursday:'Project', Friday:'Workshop' },
      '16:20-17:20': { Monday:'Seminar', Tuesday:'Workshop', Wednesday:'Project', Thursday:'Electronics Lab', Friday:'Workshop' },
    };
    const mba = {
      '09:00-10:00': { Monday:'Marketing', Tuesday:'Finance', Wednesday:'HRM', Thursday:'Operations', Friday:'Business Law' },
      '10:00-10:50': { Monday:'Finance', Tuesday:'Marketing', Wednesday:'Operations', Thursday:'HRM', Friday:'Economics' },
      '10:50-11:00': { Monday:'BREAK', Tuesday:'BREAK', Wednesday:'BREAK', Thursday:'BREAK', Friday:'BREAK' },
      '11:00-12:00': { Monday:'HRM', Tuesday:'Business Law', Wednesday:'Marketing', Thursday:'Finance', Friday:'Operations' },
      '12:00-12:45': { Monday:'Operations', Tuesday:'Economics', Wednesday:'Business Law', Thursday:'Marketing', Friday:'HRM' },
      '12:45-13:30': { Monday:'LUNCH', Tuesday:'LUNCH', Wednesday:'LUNCH', Thursday:'LUNCH', Friday:'LUNCH' },
      '13:30-14:30': { Monday:'Case Study', Tuesday:'Presentation', Wednesday:'Group Discussion', Thursday:'Project', Friday:'Workshop' },
      '14:30-15:10': { Monday:'Case Study', Tuesday:'Presentation', Wednesday:'Group Discussion', Thursday:'Project', Friday:'Workshop' },
      '15:10-15:20': { Monday:'AFTERNOON BREAK', Tuesday:'AFTERNOON BREAK', Wednesday:'AFTERNOON BREAK', Thursday:'AFTERNOON BREAK', Friday:'AFTERNOON BREAK' },
      '15:20-16:20': { Monday:'Workshop', Tuesday:'Case Study', Wednesday:'Presentation', Thursday:'Group Discussion', Friday:'Seminar' },
      '16:20-17:20': { Monday:'Presentation', Tuesday:'Workshop', Wednesday:'Seminar', Thursday:'Case Study', Friday:'Group Discussion' },
    };
    const aids = {
      '09:00-10:00': { Monday:'Machine Learning', Tuesday:'AI Ethics', Wednesday:'Data Mining', Thursday:'NLP', Friday:'Deep Learning' },
      '10:00-10:50': { Monday:'AI Ethics', Tuesday:'Machine Learning', Wednesday:'Deep Learning', Thursday:'Data Mining', Friday:'NLP' },
      '10:50-11:00': { Monday:'BREAK', Tuesday:'BREAK', Wednesday:'BREAK', Thursday:'BREAK', Friday:'BREAK' },
      '11:00-12:00': { Monday:'Data Mining', Tuesday:'Deep Learning', Wednesday:'Machine Learning', Thursday:'NLP', Friday:'AI Ethics' },
      '12:00-12:45': { Monday:'NLP', Tuesday:'Data Mining', Wednesday:'AI Ethics', Thursday:'Deep Learning', Friday:'Machine Learning' },
      '12:45-13:30': { Monday:'LUNCH', Tuesday:'LUNCH', Wednesday:'LUNCH', Thursday:'LUNCH', Friday:'LUNCH' },
      '13:30-14:30': { Monday:'Research Lab', Tuesday:'Seminar', Wednesday:'Workshop', Thursday:'Project', Friday:'Study Session' },
      '14:30-15:10': { Monday:'Research Lab', Tuesday:'Seminar', Wednesday:'Workshop', Thursday:'Project', Friday:'Study Session' },
      '15:10-15:20': { Monday:'AFTERNOON BREAK', Tuesday:'AFTERNOON BREAK', Wednesday:'AFTERNOON BREAK', Thursday:'AFTERNOON BREAK', Friday:'AFTERNOON BREAK' },
      '15:20-16:20': { Monday:'Project', Tuesday:'Workshop', Wednesday:'Study Session', Thursday:'Research Lab', Friday:'Seminar' },
      '16:20-17:20': { Monday:'Seminar', Tuesday:'Project', Wednesday:'Research Lab', Thursday:'Workshop', Friday:'Study Session' },
    };
    const it = {
      '09:00-10:00': { Monday:'Networking', Tuesday:'Cyber Security', Wednesday:'Cloud Computing', Thursday:'Software Engineering', Friday:'Database Systems' },
      '10:00-10:50': { Monday:'Cyber Security', Tuesday:'Networking', Wednesday:'Database Systems', Thursday:'Cloud Computing', Friday:'Software Engineering' },
      '10:50-11:00': { Monday:'BREAK', Tuesday:'BREAK', Wednesday:'BREAK', Thursday:'BREAK', Friday:'BREAK' },
      '11:00-12:00': { Monday:'Cloud Computing', Tuesday:'Database Systems', Wednesday:'Networking', Thursday:'Software Engineering', Friday:'Cyber Security' },
      '12:00-12:45': { Monday:'Software Engineering', Tuesday:'Cloud Computing', Wednesday:'Cyber Security', Thursday:'Database Systems', Friday:'Networking' },
      '12:45-13:30': { Monday:'LUNCH', Tuesday:'LUNCH', Wednesday:'LUNCH', Thursday:'LUNCH', Friday:'LUNCH' },
      '13:30-14:30': { Monday:'Lab', Tuesday:'Project', Wednesday:'Seminar', Thursday:'Workshop', Friday:'Study Session' },
      '14:30-15:10': { Monday:'Lab', Tuesday:'Project', Wednesday:'Seminar', Thursday:'Workshop', Friday:'Study Session' },
      '15:10-15:20': { Monday:'AFTERNOON BREAK', Tuesday:'AFTERNOON BREAK', Wednesday:'AFTERNOON BREAK', Thursday:'AFTERNOON BREAK', Friday:'AFTERNOON BREAK' },
      '15:20-16:20': { Monday:'Workshop', Tuesday:'Lab', Wednesday:'Project', Thursday:'Seminar', Friday:'Study Session' },
      '16:20-17:20': { Monday:'Project', Tuesday:'Workshop', Wednesday:'Seminar', Thursday:'Lab', Friday:'Study Session' },
    };
    const agri = {
      '09:00-10:00': { Monday:'Soil Science', Tuesday:'Crop Production', Wednesday:'Agricultural Economics', Thursday:'Irrigation Systems', Friday:'Agricultural Biotechnology' },
      '10:00-10:50': { Monday:'Crop Production', Tuesday:'Soil Science', Wednesday:'Irrigation Systems', Thursday:'Agricultural Biotechnology', Friday:'Agricultural Economics' },
      '10:50-11:00': { Monday:'BREAK', Tuesday:'BREAK', Wednesday:'BREAK', Thursday:'BREAK', Friday:'BREAK' },
      '11:00-12:00': { Monday:'Irrigation Systems', Tuesday:'Agricultural Biotechnology', Wednesday:'Soil Science', Thursday:'Agricultural Economics', Friday:'Crop Production' },
      '12:00-12:45': { Monday:'Agricultural Biotechnology', Tuesday:'Irrigation Systems', Wednesday:'Crop Production', Thursday:'Soil Science', Friday:'Agricultural Economics' },
      '12:45-13:30': { Monday:'LUNCH', Tuesday:'LUNCH', Wednesday:'LUNCH', Thursday:'LUNCH', Friday:'LUNCH' },
      '13:30-14:30': { Monday:'Field Work', Tuesday:'Seminar', Wednesday:'Lab', Thursday:'Workshop', Friday:'Project' },
      '14:30-15:10': { Monday:'Field Work', Tuesday:'Seminar', Wednesday:'Lab', Thursday:'Workshop', Friday:'Project' },
      '15:10-15:20': { Monday:'AFTERNOON BREAK', Tuesday:'AFTERNOON BREAK', Wednesday:'AFTERNOON BREAK', Thursday:'AFTERNOON BREAK', Friday:'AFTERNOON BREAK' },
      '15:20-16:20': { Monday:'Workshop', Tuesday:'Field Work', Wednesday:'Project', Thursday:'Seminar', Friday:'Lab' },
      '16:20-17:20': { Monday:'Project', Tuesday:'Workshop', Wednesday:'Seminar', Thursday:'Field Work', Friday:'Lab' },
    };
    const bme = {
      '09:00-10:00': { Monday:'Biomedical Instrumentation', Tuesday:'Biomaterials', Wednesday:'Medical Imaging', Thursday:'Rehabilitation Engineering', Friday:'Bioinformatics' },
      '10:00-10:50': { Monday:'Biomaterials', Tuesday:'Medical Imaging', Wednesday:'Rehabilitation Engineering', Thursday:'Bioinformatics', Friday:'Biomedical Instrumentation' },
      '10:50-11:00': { Monday:'BREAK', Tuesday:'BREAK', Wednesday:'BREAK', Thursday:'BREAK', Friday:'BREAK' },
      '11:00-12:00': { Monday:'Medical Imaging', Tuesday:'Rehabilitation Engineering', Wednesday:'Bioinformatics', Thursday:'Biomedical Instrumentation', Friday:'Biomaterials' },
      '12:00-12:45': { Monday:'Rehabilitation Engineering', Tuesday:'Bioinformatics', Wednesday:'Biomedical Instrumentation', Thursday:'Biomaterials', Friday:'Medical Imaging' },
      '12:45-13:30': { Monday:'LUNCH', Tuesday:'LUNCH', Wednesday:'LUNCH', Thursday:'LUNCH', Friday:'LUNCH' },
      '13:30-14:30': { Monday:'Lab', Tuesday:'Seminar', Wednesday:'Workshop', Thursday:'Project', Friday:'Study Session' },
      '14:30-15:10': { Monday:'Lab', Tuesday:'Seminar', Wednesday:'Workshop', Thursday:'Project', Friday:'Study Session' },
      '15:10-15:20': { Monday:'AFTERNOON BREAK', Tuesday:'AFTERNOON BREAK', Wednesday:'AFTERNOON BREAK', Thursday:'AFTERNOON BREAK', Friday:'AFTERNOON BREAK' },
      '15:20-16:20': { Monday:'Workshop', Tuesday:'Lab', Wednesday:'Project', Thursday:'Seminar', Friday:'Study Session' },
      '16:20-17:20': { Monday:'Project', Tuesday:'Workshop', Wednesday:'Study Session', Thursday:'Lab', Friday:'Seminar' },
    };
    const tt = { times, days, departments: { CSE: cse, ECE: ece, MBA: mba, AIDS: aids, IT: it, AGRI: agri, BME: bme } };
    this.set(this.KEYS.timetable, tt);
  },

  _seedNotices() {
    const notices = [
      { id: 1, title: 'End Semester Examination Schedule Released', content: 'The End Semester Examination timetable for all departments has been released. Students are advised to check the academic portal and prepare accordingly. Examinations will commence from July 15, 2025.', category: 'urgent', author: 'System Administrator', authorRole: 'admin', date: '2025-06-08', views: 142 },
      { id: 2, title: 'Internal Assessment - III Schedule', content: 'Internal Assessment III will be conducted from June 20 to June 25, 2025. The subject-wise schedule will be shared by respective department heads. No rescheduling requests will be entertained after June 15.', category: 'important', author: 'Academic Section', authorRole: 'admin', date: '2025-06-07', views: 98 },
      { id: 3, title: 'Technical Symposium "TechFest 2025"', content: 'The annual Technical Symposium TechFest 2025 is scheduled for July 5-6, 2025. Events include coding competitions, paper presentations, robotics, hackathon, and cultural programs. Registration open on college website.', category: 'info', author: 'Dr. Priya Sharma', authorRole: 'staff', date: '2025-06-05', views: 256 },
      { id: 4, title: 'Sports Day Registration', content: 'Annual Sports Day is scheduled for June 28, 2025. Students interested in participating in athletic events, team sports, and individual games must register with their respective Physical Education instructor by June 18.', category: 'general', author: 'Physical Education Dept.', authorRole: 'staff', date: '2025-06-04', views: 87 },
      { id: 5, title: 'Library Timing Extended for Exam Season', content: 'The college library timing has been extended to 7:00 AM – 9:00 PM on all weekdays and 8:00 AM – 6:00 PM on weekends starting June 10, 2025 through July 20, 2025 to support students during examinations.', category: 'info', author: 'Library Department', authorRole: 'staff', date: '2025-06-03', views: 73 },
      { id: 6, title: 'Scholarship Applications Open', content: 'Applications for the Merit-cum-Means scholarship for academic year 2025-26 are now open. Eligible students (≥75% aggregate) may submit applications to the scholarship cell along with required documents by June 30, 2025.', category: 'important', author: 'Scholarship Cell', authorRole: 'admin', date: '2025-06-02', views: 189 },
    ];
    this.set(this.KEYS.notices, notices);
  },

  _seedAttendance() {
    // Format: { studentId?, staffId?, subject, department, records: [{day, status, date}] }
    const subjects = {
      CSE: ['Data Structures', 'Algorithms', 'DBMS', 'Web Technology', 'Python'],
      ECE: ['Digital Electronics', 'Signals & Systems', 'VLSI', 'Microprocessors', 'Communication Systems'],
      MBA: ['Marketing', 'Finance', 'HRM', 'Operations', 'Business Law'],
      AIDS: ['Machine Learning', 'AI Ethics', 'Data Mining', 'Natural Language Processing', 'Deep Learning'],
      IT: ['Networking', 'Cyber Security', 'Cloud Computing', 'Software Engineering', 'Database Systems'],
      AGRI: ['Soil Science', 'Crop Production', 'Agricultural Economics', 'Irrigation Systems', 'Agri Biotechnology'],
      BME: ['Biomedical Instrumentation', 'Biomaterials', 'Medical Imaging', 'Rehabilitation Engineering', 'Bioinformatics'],
    };
    const attendance = [];
    let id = 1;

    // For each student, generate attendance for each subject
    const students = this.get(this.KEYS.students);
    students.forEach(student => {
      const subjectList = subjects[student.department] || subjects.CSE;
      subjectList.forEach(subject => {
        const totalClasses = 20;
        const present = Math.floor(Math.random() * 8) + 12; // 12-19 present out of 20
        const records = [];
        let presentCount = 0;
        for (let d = 1; d <= totalClasses; d++) {
          const status = presentCount < present ? (Math.random() > 0.1 ? 'present' : 'absent') : 'absent';
          if (status === 'present') presentCount++;
          records.push({ day: d, status, date: null });
        }
        attendance.push({
          id: id++,
          studentId: student.id,
          subject,
          department: student.department,
          totalClasses,
          presentClasses: records.filter(r => r.status === 'present').length,
          records,
          role: 'student',
        });
      });
    });

    // For each staff member, generate a simple attendance summary record
    const staff = this.get(this.KEYS.staff);
    staff.forEach(member => {
      const totalDays = 22;
      const presentDays = Math.floor(Math.random() * 5) + 17; // 17-21 present
      const records = Array.from({ length: totalDays }, (_, idx) => ({ day: idx + 1, status: idx < presentDays ? 'present' : 'absent', date: null }));
      attendance.push({
        id: id++,
        staffId: member.id,
        subject: 'Attendance',
        department: member.department,
        totalClasses: totalDays,
        presentClasses: records.filter(r => r.status === 'present').length,
        records,
        role: 'staff',
      });
    });

    this.set(this.KEYS.attendance, attendance);
  },

  _seedMarks() {
    const subjects = {
      CSE: ['Data Structures', 'Algorithms', 'DBMS', 'Web Technology', 'Python'],
      ECE: ['Digital Electronics', 'Signals & Systems', 'VLSI', 'Microprocessors', 'Communication Systems'],
      MBA: ['Marketing', 'Finance', 'HRM', 'Operations', 'Business Law'],
      AIDS: ['Machine Learning', 'AI Ethics', 'Data Mining', 'Natural Language Processing', 'Deep Learning'],
      IT: ['Networking', 'Cyber Security', 'Cloud Computing', 'Software Engineering', 'Database Systems'],
      AGRI: ['Soil Science', 'Crop Production', 'Agricultural Economics', 'Irrigation Systems', 'Agri Biotechnology'],
      BME: ['Biomedical Instrumentation', 'Biomaterials', 'Medical Imaging', 'Rehabilitation Engineering', 'Bioinformatics'],
    };
    const marks = [];
    let id = 1;
    const students = this.get(this.KEYS.students);
    students.forEach(student => {
      const subjectList = subjects[student.department] || subjects.CSE;
      subjectList.forEach(subject => {
        const ia1 = Math.floor(Math.random() * 15) + 10;
        const ia2 = Math.floor(Math.random() * 15) + 10;
        const ia3 = Math.floor(Math.random() * 15) + 10;
        const midterm = Math.floor(Math.random() * 20) + 30;
        const total = ia1 + ia2 + ia3 + midterm;
        const maxTotal = 100;
        const percentage = Math.round((total / maxTotal) * 100);
        let grade;
        if (percentage >= 90) grade = 'A+';
        else if (percentage >= 80) grade = 'A';
        else if (percentage >= 70) grade = 'B';
        else if (percentage >= 60) grade = 'C';
        else if (percentage >= 50) grade = 'D';
        else grade = 'F';
        marks.push({ id: id++, studentId: student.id, department: student.department, subject, ia1, ia2, ia3, midterm, total, maxTotal, percentage, grade });
      });
    });
    this.set(this.KEYS.marks, marks);
  },

  // ---- HELPERS ----
  getStudentByRollNo(rollNo) {
    return this.get(this.KEYS.students).find(s => s.rollNo === rollNo) || null;
  },
  getStudentAttendance(studentId) {
    return this.get(this.KEYS.attendance).filter(a => a.studentId === studentId && a.role === 'student');
  },
  getStaffAttendance(staffId) {
    return this.get(this.KEYS.attendance).filter(a => a.staffId === staffId && a.role === 'staff');
  },
  getStaffAssignedStudents(staffId) {
    const staff = this.findById(this.KEYS.staff, staffId);
    if (!staff || !staff.department) return [];
    return this.getDepartmentStudents(staff.department);
  },
  getStaffClassMarks(staffId) {
    const staff = this.findById(this.KEYS.staff, staffId);
    if (!staff) return [];
    const subjects = staff.subjects || [];
    return this.get(this.KEYS.marks).filter(m => m.department === staff.department && subjects.includes(m.subject));
  },
  getStaffStudents(staffId) {
    return this.getStaffAssignedStudents(staffId);
  },
  removeByFilter(key, predicate) {
    const filtered = this.get(key).filter(item => !predicate(item));
    this.set(key, filtered);
  },
  getSetting(key, defaultValue = null) {
    const settings = this.getObj(this.KEYS.settings);
    return settings.hasOwnProperty(key) ? settings[key] : defaultValue;
  },
  setSetting(key, value) {
    const settings = this.getObj(this.KEYS.settings);
    settings[key] = value;
    this.set(this.KEYS.settings, settings);
    return settings;
  },
  getCollegeLogo() {
    return this.getSetting('collegeLogo', null);
  },
  setCollegeLogo(dataUri) {
    return this.setSetting('collegeLogo', dataUri);
  },
  clearCollegeLogo() {
    const settings = this.getObj(this.KEYS.settings);
    if (settings.hasOwnProperty('collegeLogo')) {
      delete settings.collegeLogo;
      this.set(this.KEYS.settings, settings);
    }
    return settings;
  },
  deleteStudent(studentId) {
    const student = this.findById(this.KEYS.students, studentId);
    if (!student) return false;
    const users = this.get(this.KEYS.users).filter(u => u.role === 'student' && u.studentId === studentId);
    const attendance = this.get(this.KEYS.attendance).filter(a => a.role === 'student' && a.studentId === studentId);
    const marks = this.get(this.KEYS.marks).filter(m => m.studentId === studentId);
    const deletedAt = new Date().toISOString();
    const deletedRecord = {
      id: uid(),
      profileId: student.id,
      role: 'student',
      data: student,
      users,
      attendance,
      marks,
      deletedAt,
    };
    this.pushDeletedProfile(deletedRecord);
    this.remove(this.KEYS.students, studentId);
    users.forEach(user => this.remove(this.KEYS.users, user.id));
    attendance.forEach(record => this.remove(this.KEYS.attendance, record.id));
    marks.forEach(record => this.remove(this.KEYS.marks, record.id));
    return true;
  },
  deleteStaff(staffId) {
    const member = this.findById(this.KEYS.staff, staffId);
    if (!member) return false;
    const users = this.get(this.KEYS.users).filter(u => u.role === 'staff' && u.staffId === staffId);
    const attendance = this.get(this.KEYS.attendance).filter(a => a.role === 'staff' && a.staffId === staffId);
    const deletedAt = new Date().toISOString();
    const deletedRecord = {
      id: uid(),
      profileId: member.id,
      role: 'staff',
      data: member,
      users,
      attendance,
      deletedAt,
    };
    this.pushDeletedProfile(deletedRecord);
    this.remove(this.KEYS.staff, staffId);
    users.forEach(user => this.remove(this.KEYS.users, user.id));
    attendance.forEach(record => this.remove(this.KEYS.attendance, record.id));
    return true;
  },
  isStaffAllowedToDeleteStudent(staffId, studentId) {
    const staff = this.findById(this.KEYS.staff, staffId);
    const student = this.findById(this.KEYS.students, studentId);
    return staff && student && staff.department && student.department && staff.department === student.department;
  },
  getStaffDepartmentAttendance(staffId) {
    const staff = this.findById(this.KEYS.staff, staffId);
    if (!staff) return [];
    return this.get(this.KEYS.attendance).filter(a => a.role === 'student' && a.department === staff.department);
  },
  getStaffStudentMarks(staffId) {
    const staff = this.findById(this.KEYS.staff, staffId);
    if (!staff) return [];
    const subjects = staff.subjects || [];
    return this.get(this.KEYS.marks).filter(m => m.department === staff.department && subjects.includes(m.subject));
  },
  getStudentMarks(studentId) {
    return this.get(this.KEYS.marks).filter(m => m.studentId === studentId);
  },
  getAttendanceCampusSettings() {
    const defaults = { latitude: 12.9716, longitude: 77.5946, radiusMeters: 500 };
    const saved = this.getSetting('attendanceCampus', null);
    return saved ? { ...defaults, ...saved } : defaults;
  },
  setAttendanceCampusSettings(config) {
    const merged = { ...this.getAttendanceCampusSettings(), ...config };
    this.setSetting('attendanceCampus', merged);
    return merged;
  },
  distanceBetweenCoordinates(lat1, lon1, lat2, lon2) {
    const toRad = value => (value * Math.PI) / 180;
    const earthRadius = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadius * c;
  },
  isLocationInsideCampus(lat, lon) {
    const campus = this.getAttendanceCampusSettings();
    const distance = this.distanceBetweenCoordinates(lat, lon, campus.latitude, campus.longitude);
    return distance <= (campus.radiusMeters || 500);
  },
  markStaffAttendanceVerification(staffId, payload) {
    const staff = this.findById(this.KEYS.staff, staffId);
    if (!staff) return null;

    const now = new Date();
    const date = payload.date || now.toISOString().split('T')[0];
    const time = payload.time || now.toTimeString().split(' ')[0];
    const status = payload.status === 'present' ? 'present' : 'absent';
    const verified = payload.status === 'present';
    const attendance = this.get(this.KEYS.attendance);
    const existingRecord = attendance.find(record => record.role === 'staff' && record.staffId === staffId && record.subject === 'Attendance' && record.records?.some(item => item.date === date));

    const verificationEntry = {
      day: 1,
      status,
      date,
      time,
      timestamp: now.toISOString(),
      verified,
      verificationStatus: verified ? 'verified' : 'rejected',
      photoVerificationStatus: payload.photoVerificationStatus || (verified ? 'verified' : 'failed'),
      locationVerificationStatus: payload.locationVerificationStatus || (verified ? 'verified' : 'failed'),
      reason: payload.reason || '',
      photoMatchScore: payload.photoMatchScore ?? null,
      capturedPhoto: payload.capturedPhoto || null,
      location: payload.location || null,
      gpsCoordinates: payload.location || null,
      staffId,
    };

    if (existingRecord) {
      const existingIndex = existingRecord.records.findIndex(item => item.date === date);
      if (existingIndex >= 0) {
        existingRecord.records[existingIndex] = verificationEntry;
      } else {
        existingRecord.records.push(verificationEntry);
      }
      existingRecord.totalClasses = existingRecord.records.length;
      existingRecord.presentClasses = existingRecord.records.filter(item => item.status === 'present').length;
      existingRecord.verificationStatus = verified ? 'verified' : 'rejected';
      existingRecord.lastVerification = {
        status,
        timestamp: now.toISOString(),
        location: payload.location || null,
        capturedPhoto: payload.capturedPhoto || null,
        photoVerificationStatus: verificationEntry.photoVerificationStatus,
        locationVerificationStatus: verificationEntry.locationVerificationStatus,
      };
      this.update(this.KEYS.attendance, existingRecord.id, existingRecord);
      return existingRecord;
    }

    const newRecord = {
      id: this.nextId(this.KEYS.attendance),
      staffId,
      subject: 'Attendance',
      department: staff.department,
      totalClasses: 1,
      presentClasses: verified ? 1 : 0,
      records: [verificationEntry],
      role: 'staff',
      date,
      time,
      verificationStatus: verified ? 'verified' : 'rejected',
      lastVerification: {
        status,
        timestamp: now.toISOString(),
        location: payload.location || null,
        capturedPhoto: payload.capturedPhoto || null,
        photoVerificationStatus: verificationEntry.photoVerificationStatus,
        locationVerificationStatus: verificationEntry.locationVerificationStatus,
      },
    };

    this.push(this.KEYS.attendance, newRecord);
    return newRecord;
  },
  _ensureDepartments() {
    const existing = this.get(this.KEYS.departments);
    const expected = [
      { id: 1, code: 'CSE', name: 'Computer Science & Engineering', hod: 'Dr. Priya Sharma', students: 0, color: '#6C63FF' },
      { id: 2, code: 'ECE', name: 'Electronics & Communication Engg', hod: 'Dr. Rajesh Kumar', students: 0, color: '#00D4AA' },
      { id: 3, code: 'MBA', name: 'Master of Business Administration', hod: 'Dr. Anita Verma', students: 0, color: '#FF6B9D' },
      { id: 4, code: 'AIDS', name: 'Artificial Intelligence & Data Science', hod: 'Dr. Suresh Pillai', students: 0, color: '#FFA502' },
      { id: 5, code: 'IT', name: 'Information Technology', hod: 'Dr. Lakshmi Nair', students: 0, color: '#54A0FF' },
      { id: 6, code: 'AGRI', name: 'Agriculture Engineering', hod: 'Dr. Sonia Kapoor', students: 0, color: '#9B59B6' },
      { id: 7, code: 'BME', name: 'Biomedical Engineering', hod: 'Dr. Mohan Das', students: 0, color: '#2ECC71' },
    ];
    const merged = expected.map(dep => existing.find(d => d.code === dep.code) || dep);
    if (JSON.stringify(merged) !== JSON.stringify(existing)) {
      this.set(this.KEYS.departments, merged);
      console.log('[AcademIQ] Ensured department seed data is up to date.');
    }
  },
  _ensureStudents() {
    const existing = this.get(this.KEYS.students);
    const deletedRollNos = this.getDeletedProfiles().filter(r => r.role === 'student').map(r => r.data.rollNo);
    const expected = [
      { id: 11, rollNo: 'AIDS001', name: 'Aanya Joshi', email: 'aanya.joshi@student.edu', phone: '9900001011', department: 'AIDS', year: '1', dob: '2005-05-20', address: '12 Anand Nagar, Pune', gender: 'Female', bloodGroup: 'A+', parentName: 'Sunita Joshi', parentPhone: '9900002011', admissionDate: '2024-06-01', status: 'active' },
      { id: 12, rollNo: 'AIDS002', name: 'Kabir Mehta', email: 'kabir.mehta@student.edu', phone: '9900001012', department: 'AIDS', year: '1', dob: '2005-03-15', address: '8 Vasant Kunj, Delhi', gender: 'Male', bloodGroup: 'B+', parentName: 'Rajesh Mehta', parentPhone: '9900002012', admissionDate: '2024-06-01', status: 'active' },
      { id: 13, rollNo: 'IT001', name: 'Nina Ramesh', email: 'nina.ramesh@student.edu', phone: '9900001013', department: 'IT', year: '2', dob: '2004-11-12', address: '25 HSR Layout, Bangalore', gender: 'Female', bloodGroup: 'O+', parentName: 'Ramesh Kumar', parentPhone: '9900002013', admissionDate: '2023-06-01', status: 'active' },
      { id: 14, rollNo: 'IT002', name: 'Aditya Singh', email: 'aditya.singh@student.edu', phone: '9900001014', department: 'IT', year: '2', dob: '2004-09-09', address: '31 Sector 17, Chandigarh', gender: 'Male', bloodGroup: 'A-', parentName: 'Sonia Singh', parentPhone: '9900002014', admissionDate: '2023-06-01', status: 'active' },
      { id: 15, rollNo: 'AGRI001', name: 'Aditi Patel', email: 'aditi.patel@student.edu', phone: '9900001015', department: 'AGRI', year: '3', dob: '2003-10-05', address: '18 Model Town, Ludhiana', gender: 'Female', bloodGroup: 'B+', parentName: 'Hitesh Patel', parentPhone: '9900002015', admissionDate: '2022-06-01', status: 'active' },
      { id: 16, rollNo: 'AGRI002', name: 'Rohit Kumar', email: 'rohit.kumar@student.edu', phone: '9900001016', department: 'AGRI', year: '3', dob: '2003-12-21', address: '44 Shivaji Nagar, Pune', gender: 'Male', bloodGroup: 'O-', parentName: 'Sunil Kumar', parentPhone: '9900002016', admissionDate: '2022-06-01', status: 'active' },
      { id: 17, rollNo: 'BME001', name: 'Sara Thomas', email: 'sara.thomas@student.edu', phone: '9900001017', department: 'BME', year: '2', dob: '2004-05-02', address: '6 Kakkanad, Kochi', gender: 'Female', bloodGroup: 'AB+', parentName: 'Thomas George', parentPhone: '9900002017', admissionDate: '2023-06-01', status: 'active' },
      { id: 18, rollNo: 'BME002', name: 'Vivek Sharma', email: 'vivek.sharma@student.edu', phone: '9900001018', department: 'BME', year: '2', dob: '2004-08-28', address: '17 Raj Nagar, Ghaziabad', gender: 'Male', bloodGroup: 'A+', parentName: 'Mohan Sharma', parentPhone: '9900002018', admissionDate: '2023-06-01', status: 'active' },
    ];
    const missing = expected.filter(student => !existing.some(s => s.rollNo === student.rollNo) && !deletedRollNos.includes(student.rollNo));
    if (missing.length) {
      const merged = existing.concat(missing);
      this.set(this.KEYS.students, merged);
      console.log('[AcademIQ] Added missing seeded students.');
    }
  },
  _ensureStudentUsers() {
    const existing = this.get(this.KEYS.users);
    const deletedStudentIds = this.getDeletedProfiles().filter(r => r.role === 'student').map(r => r.profileId);
    const expected = [
      { id: 20, username: 'AIDS001', password: 'student123', role: 'student', studentId: 11, name: 'Aanya Joshi', email: 'aanya.joshi@student.edu' },
      { id: 21, username: 'AIDS002', password: 'student123', role: 'student', studentId: 12, name: 'Kabir Mehta', email: 'kabir.mehta@student.edu' },
      { id: 22, username: 'IT001', password: 'student123', role: 'student', studentId: 13, name: 'Nina Ramesh', email: 'nina.ramesh@student.edu' },
      { id: 23, username: 'IT002', password: 'student123', role: 'student', studentId: 14, name: 'Aditya Singh', email: 'aditya.singh@student.edu' },
      { id: 24, username: 'AGRI001', password: 'student123', role: 'student', studentId: 15, name: 'Aditi Patel', email: 'aditi.patel@student.edu' },
      { id: 25, username: 'AGRI002', password: 'student123', role: 'student', studentId: 16, name: 'Rohit Kumar', email: 'rohit.kumar@student.edu' },
      { id: 26, username: 'BME001', password: 'student123', role: 'student', studentId: 17, name: 'Sara Thomas', email: 'sara.thomas@student.edu' },
      { id: 27, username: 'BME002', password: 'student123', role: 'student', studentId: 18, name: 'Vivek Sharma', email: 'vivek.sharma@student.edu' },
    ];
    const missing = expected.filter(user => !existing.some(u => u.username === user.username) && !deletedStudentIds.includes(user.studentId));
    if (missing.length) {
      const merged = existing.concat(missing);
      this.set(this.KEYS.users, merged);
      console.log('[AcademIQ] Added missing student user records.');
    }
  },
  _ensureStaff() {
    const existing = this.get(this.KEYS.staff);
    const expected = [
      { id: 1, name: 'Dr. Priya Sharma', email: 'priya.sharma@academiq.edu', phone: '9876543210', department: 'CSE', designation: 'Associate Professor', subjects: ['Data Structures', 'Algorithms', 'DBMS'], joinDate: '2018-06-01', qualification: 'Ph.D Computer Science', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
      { id: 2, name: 'Dr. Rajesh Kumar', email: 'rajesh.kumar@academiq.edu', phone: '9876543211', department: 'ECE', designation: 'Professor', subjects: ['Digital Electronics', 'Signals & Systems', 'VLSI'], joinDate: '2015-07-15', qualification: 'Ph.D Electronics', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
      { id: 3, name: 'Dr. Anita Verma', email: 'anita.verma@academiq.edu', phone: '9876543212', department: 'MBA', designation: 'Professor', subjects: ['Marketing', 'Finance', 'HRM'], joinDate: '2016-08-01', qualification: 'Ph.D Management', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
      { id: 4, name: 'Mr. Mohan Das', email: 'mohan.das@academiq.edu', phone: '9876543213', department: 'CSE', designation: 'Assistant Professor', subjects: ['Programming in C', 'Web Technology', 'Python'], joinDate: '2020-01-10', qualification: 'M.Tech', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
      { id: 5, name: 'Ms. Sunita Rao', email: 'sunita.rao@academiq.edu', phone: '9876543214', department: 'ECE', designation: 'Assistant Professor', subjects: ['Circuit Theory', 'Microprocessors', 'Communication Systems'], joinDate: '2021-06-15', qualification: 'M.E Electronics', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
      { id: 6, name: 'Dr. Suresh Pillai', email: 'suresh.pillai@academiq.edu', phone: '9876543215', department: 'AIDS', designation: 'Professor', subjects: ['Machine Learning', 'AI Ethics', 'Data Mining'], joinDate: '2019-03-01', qualification: 'Ph.D Artificial Intelligence', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
      { id: 7, name: 'Dr. Lakshmi Nair', email: 'lakshmi.nair@academiq.edu', phone: '9876543216', department: 'IT', designation: 'Associate Professor', subjects: ['Networking', 'Cyber Security', 'Cloud Computing'], joinDate: '2020-07-05', qualification: 'Ph.D Information Technology', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
      { id: 8, name: 'Dr. Sonia Kapoor', email: 'sonia.kapoor@academiq.edu', phone: '9876543217', department: 'AGRI', designation: 'Assistant Professor', subjects: ['Soil Science', 'Crop Production', 'Irrigation Systems'], joinDate: '2021-02-18', qualification: 'Ph.D Agricultural Science', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
      { id: 9, name: 'Dr. Mohan Das', email: 'mohan.das2@academiq.edu', phone: '9876543218', department: 'BME', designation: 'Associate Professor', subjects: ['Medical Imaging', 'Bioinformatics', 'Biomedical Instrumentation'], joinDate: '2018-10-28', qualification: 'Ph.D Biomedical Engineering', currentActivityType: 'free', currentActivityNote: '', lastStatusUpdate: new Date().toISOString(), status: 'active' },
    ];
    const merged = expected.reduce((acc, staff) => {
      const existingRecord = existing.find(s => s.email === staff.email || s.name === staff.name);
      if (existingRecord) return acc.concat(existingRecord);
      return acc.concat(staff);
    }, existing.filter(entry => !expected.some(staff => staff.email === entry.email || staff.name === entry.name)));
    if (merged.length !== existing.length) {
      this.set(this.KEYS.staff, merged);
      console.log('[AcademIQ] Ensured staff seed data is present.');
    }
  },
  _ensureStaffUsers() {
    const existing = this.get(this.KEYS.users);
    const expected = [
      { username: 'lakshmi.nair', password: 'staff123', role: 'staff', staffId: 7, name: 'Dr. Lakshmi Nair', email: 'lakshmi.nair@academiq.edu' },
      { username: 'sonia.kapoor', password: 'staff123', role: 'staff', staffId: 8, name: 'Dr. Sonia Kapoor', email: 'sonia.kapoor@academiq.edu' },
      { username: 'mohan.das2', password: 'staff123', role: 'staff', staffId: 9, name: 'Dr. Mohan Das', email: 'mohan.das2@academiq.edu' },
      { username: 'suresh.pillai', password: 'staff123', role: 'staff', staffId: 6, name: 'Dr. Suresh Pillai', email: 'suresh.pillai@academiq.edu' },
    ];
    const missing = expected.filter(user => !existing.some(u => u.username === user.username));
    if (missing.length) {
      let nextId = this.nextId(this.KEYS.users);
      const newUsers = missing.map(user => ({ ...user, id: nextId++ }));
      this.set(this.KEYS.users, existing.concat(newUsers));
      console.log('[AcademIQ] Added missing staff user records.');
    }
  },
  getActiveStudents() {
    return this.get(this.KEYS.students).filter(s => s.status !== 'deleted');
  },
  getDepartmentStudents(dept) {
    return this.getActiveStudents().filter(s => s.department === dept);
  },
  generateRollNo(dept) {
    const students = this.getDepartmentStudents(dept);
    const nums = students.map(s => parseInt(s.rollNo.replace(dept, '')) || 0);
    const next = nums.length ? Math.max(...nums) + 1 : 1;
    return `${dept}${String(next).padStart(3, '0')}`;
  },
  getCurrentTimetableInfo() {
    const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const today = days[new Date().getDay()];
    const tt = this.getObj(this.KEYS.timetable);
    const times = tt.times || [];
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    let currentSlot = null;
    for (const time of times) {
      const [start, end] = time.split('-').map(part => {
        const [h, m] = part.split(':').map(Number);
        return h * 60 + m;
      });
      if (nowMinutes >= start && nowMinutes < end) {
        currentSlot = time;
        break;
      }
    }
    return { today, currentSlot, nowMinutes };
  },
  getStaffCurrentState(staff) {
    const statusInfo = this.getFacultyStatusInfo(staff);
    return {
      category: statusInfo.type,
      label: statusInfo.label,
      note: statusInfo.note,
      color: statusInfo.color,
      badge: statusInfo.badge,
      lastUpdatedText: statusInfo.lastUpdatedText,
      isStale: statusInfo.isStale,
    };
  },
  getFacultyForSubject(dept, subject) {
    if (!subject || subject === 'BREAK' || subject === 'LUNCH' || subject === '—') return null;
    return this.get(this.KEYS.staff).find(s => s.department === dept && s.subjects?.includes(subject)) || null;
  },
  getFacultyStatusInfo(staff) {
    if (!staff) return { type: 'unknown', label: 'Unknown', badge: 'secondary', note: '', lastUpdated: null, lastUpdatedText: 'Never updated', isStale: false };
    const type = staff.currentActivityType || 'free';
    const note = staff.currentActivityNote || '';
    const lastUpdated = staff.lastStatusUpdate ? new Date(staff.lastStatusUpdate) : null;
    const ageMinutes = lastUpdated ? Math.floor((Date.now() - lastUpdated.getTime()) / 60000) : null;
    const isStale = ageMinutes !== null && ageMinutes > 60 && type !== 'absent';
    const statusType = isStale ? 'inactive' : type;
    const statuses = {
      class: { badge: 'success', label: note ? `Class • ${note}` : 'Taking Class', color: 'var(--success)' },
      free: { badge: 'available', label: note ? `Available • ${note}` : 'Free / Available', color: '#b37f00' },
      absent: { badge: 'danger', label: note ? `Absent • ${note}` : 'Absent / Unavailable', color: 'var(--danger)' },
      meeting: { badge: 'meeting', label: note ? `Meeting • ${note}` : 'Meeting', color: 'rgba(255, 159, 67, 0.18)' },
      admin_duty: { badge: 'admin-duty', label: note ? `Admin Duty • ${note}` : 'Admin Duty', color: 'rgba(0, 212, 170, 0.16)' },
      paper_work: { badge: 'paper', label: note ? `Paper Work • ${note}` : 'Paper Valuation / Correction', color: 'rgba(159, 102, 255, 0.16)' },
      research: { badge: 'research', label: note ? `Research Work • ${note}` : 'Research Work', color: 'rgba(84, 160, 255, 0.16)' },
      other: { badge: 'other', label: note ? note : 'Official Work', color: 'rgba(108, 99, 255, 0.08)' },
      inactive: { badge: 'inactive', label: note ? `Inactive • ${note}` : 'Inactive / Not Updated', color: 'var(--danger)' },
      unknown: { badge: 'secondary', label: note || 'Unknown', color: 'rgba(136, 136, 136, 0.15)' },
    };
    const status = statuses[statusType] || statuses.other;
    let lastUpdatedText = 'Never updated';
    if (lastUpdated) {
      const diffMinutes = ageMinutes;
      lastUpdatedText = diffMinutes < 1 ? 'Just now' : diffMinutes < 60 ? `${diffMinutes} min ago` : `${Math.floor(diffMinutes / 60)}h ${diffMinutes % 60}m ago`;
    }
    return {
      type: statusType,
      label: status.label,
      badge: status.badge,
      color: status.color,
      note,
      lastUpdated,
      lastUpdatedText,
      ageMinutes,
      isStale,
    };
  },
  setStaffStatus(staffId, type, note) {
    const staff = this.findById(this.KEYS.staff, staffId);
    if (!staff) return null;
    const statusType = type || (note ? 'other' : 'free');
    const lastStatusUpdate = new Date().toISOString();
    return this.update(this.KEYS.staff, staffId, {
      currentActivityType: statusType,
      currentActivityNote: note || '',
      lastStatusUpdate,
    });
  },
  setStaffActivity(staffId, note, type) {
    return this.setStaffStatus(staffId, type, note);
  },
  normalizeDateValue(rawValue) {
    if (!rawValue) return null;
    const value = String(rawValue).trim();
    const ymd = /^([0-9]{4})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.exec(value);
    if (ymd && this.isValidYMD(ymd[1], ymd[2], ymd[3])) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
    const dmy = /^([0-9]{2})[\/\-]([0-9]{2})[\/\-]([0-9]{4})$/.exec(value);
    if (dmy && this.isValidYMD(dmy[3], dmy[2], dmy[1])) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    const ymdSlash = /^([0-9]{4})[\/\-]([0-9]{2})[\/\-]([0-9]{2})$/.exec(value);
    if (ymdSlash && this.isValidYMD(ymdSlash[1], ymdSlash[2], ymdSlash[3])) return `${ymdSlash[1]}-${ymdSlash[2]}-${ymdSlash[3]}`;
    return null;
  },
  isValidYMD(year, month, day) {
    const date = new Date(`${year}-${month}-${day}`);
    return date instanceof Date && !Number.isNaN(date.getTime()) &&
      String(date.getFullYear()) === String(year) &&
      String(date.getMonth() + 1).padStart(2, '0') === String(month) &&
      String(date.getDate()).padStart(2, '0') === String(day);
  },
};

// Utility: generate unique ID
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Utility: format date
function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Utility: get initials
function getInitials(name) {
  return name ? name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() : '?';
}

// Utility: get grade class
function gradeClass(grade) {
  const map = { 'A+': 'grade-aplus', 'A': 'grade-a', 'B': 'grade-b', 'C': 'grade-c', 'D': 'grade-d', 'F': 'grade-f' };
  return map[grade] || 'grade-c';
}

// Utility: attendance color
function attColor(pct) {
  if (pct >= 85) return 'var(--success)';
  if (pct >= 75) return 'var(--warning)';
  return 'var(--danger)';
}

// Initialize on load
DB.seedAll();
DB.initializeBackendSync();
