/* ============================================
   AcademIQ ERP — Authentication Module
   ============================================ */

const Auth = {
  login(username, password, role) {
    const users = DB.get(DB.KEYS.users);
    const normalizedUsername = String(username || '').trim().toLowerCase();
    const normalizedPassword = String(password || '');

    const user = users.find(u =>
      String(u.username || '').toLowerCase() === normalizedUsername &&
      u.password === normalizedPassword &&
      u.role === role
    );

    if (!user) {
      const matchingCreds = users.find(u =>
        String(u.username || '').toLowerCase() === normalizedUsername &&
        u.password === normalizedPassword
      );
      if (matchingCreds) {
        return {
          success: false,
          message: `This account belongs to ${matchingCreds.role}. Please use the ${matchingCreds.role} login page.`,
        };
      }
      return { success: false, message: 'Invalid credentials. Please try again.' };
    }

    // Store session
    const session = {
      userId: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
      staffId: user.staffId || null,
      studentId: user.studentId || null,
      loginTime: new Date().toISOString(),
    };
    sessionStorage.setItem(DB.KEYS.session, JSON.stringify(session));
    return { success: true, user: session };
  },

  logout() {
    sessionStorage.removeItem(DB.KEYS.session);
    window.location.href = '../index.html';
  },

  getSession() {
    try { return JSON.parse(sessionStorage.getItem(DB.KEYS.session)); }
    catch { return null; }
  },

  isLoggedIn() {
    return !!this.getSession();
  },

  requireAuth(expectedRole) {
    const session = this.getSession();
    if (!session) {
      window.location.href = '../index.html';
      return null;
    }
    if (expectedRole && session.role !== expectedRole) {
      // Redirect to correct dashboard
      this._redirectToDashboard(session.role);
      return null;
    }
    return session;
  },

  _redirectToDashboard(role) {
    const map = {
      admin:   '../pages/admin-dashboard.html',
      staff:   '../pages/staff-dashboard.html',
      student: '../pages/student-dashboard.html',
    };
    window.location.href = map[role] || '../index.html';
  },

  changePassword(userId, oldPassword, newPassword) {
    const users = DB.get(DB.KEYS.users);
    const user = users.find(u => u.id === userId);
    if (!user) return { success: false, message: 'User not found.' };
    if (user.password !== oldPassword) return { success: false, message: 'Old password incorrect.' };
    DB.update(DB.KEYS.users, userId, { password: newPassword });
    return { success: true };
  },

  resetPassword(username, email, newPassword, role = 'student') {
    const users = DB.get(DB.KEYS.users);
    let user = users.find(u =>
      u.username.toLowerCase() === username.toLowerCase() &&
      u.email?.toLowerCase() === email.toLowerCase() &&
      u.role === role
    );

    if (!user && role === 'student') {
      const candidate = users.find(u =>
        u.username.toLowerCase() === username.toLowerCase() &&
        u.role === role
      );
      if (candidate) {
        const student = DB.findById(DB.KEYS.students, candidate.studentId);
        if (student && student.email?.toLowerCase() === email.toLowerCase()) {
          user = candidate;
          if (!user.email) {
            DB.update(DB.KEYS.users, user.id, { email: student.email });
            user.email = student.email;
          }
        }
      }
    }

    if (!user) {
      return { success: false, message: 'Student record not found. Please check your Roll Number and email.' };
    }
    if (newPassword.length < 6) {
      return { success: false, message: 'Password must be at least 6 characters.' };
    }
    DB.update(DB.KEYS.users, user.id, { password: newPassword });
    return { success: true };
  },
};

/* ============================================
   Toast Notification System
   ============================================ */
const Toast = {
  show(title, message = '', type = 'info', duration = 4000) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <span class="toast-icon">${icons[type] || icons.info}</span>
      <div class="toast-content">
        <div class="toast-title">${title}</div>
        ${message ? `<div class="toast-msg">${message}</div>` : ''}
      </div>
      <button class="toast-close" onclick="this.parentElement.remove()">×</button>
    `;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('removing');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  success(title, msg) { this.show(title, msg, 'success'); },
  error(title, msg)   { this.show(title, msg, 'error'); },
  warning(title, msg) { this.show(title, msg, 'warning'); },
  info(title, msg)    { this.show(title, msg, 'info'); },
};
