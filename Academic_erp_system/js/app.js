/* ============================================
   AcademIQ ERP — Main App / Login Page Logic
   ============================================ */

// ---- Particle Effect ----
(function initParticles() {
  const canvas = document.getElementById('particles-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let W = canvas.width = window.innerWidth;
  let H = canvas.height = window.innerHeight;

  const particles = Array.from({ length: 60 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: Math.random() * 1.5 + 0.5,
    dx: (Math.random() - 0.5) * 0.4,
    dy: -Math.random() * 0.5 - 0.2,
    opacity: Math.random() * 0.4 + 0.1,
  }));

  function draw() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(108, 99, 255, ${p.opacity})`;
      ctx.fill();

      p.x += p.dx;
      p.y += p.dy;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
      if (p.x < -10) p.x = W + 10;
      if (p.x > W + 10) p.x = -10;
    });
    requestAnimationFrame(draw);
  }
  draw();

  window.addEventListener('resize', () => {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  });
})();

// ---- Clock ----
function updateClock() {
  const el = document.getElementById('clock');
  if (!el) return;
  el.textContent = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
setInterval(updateClock, 1000);
updateClock();

// ---- Login Page Logic ----
(function loginPage() {
  const form = document.getElementById('login-form');
  if (!form) return;

  loadCollegeLogo();
  setupLogoUpload();

  // If already logged in, redirect
  const session = Auth.getSession();
  if (session) {
    const map = { admin: 'pages/admin-dashboard.html', staff: 'pages/staff-dashboard.html', student: 'pages/student-dashboard.html' };
    window.location.href = map[session.role] || '#';
    return;
  }

  let currentRole = 'admin';

  // Role tab switching
  const tabs = document.querySelectorAll('.role-tab');
  const demoCreds = document.getElementById('demo-creds');
  const userLabel = document.querySelector('label[for="username"]');

  const demosMap = {
    admin:   { cred: 'admin / admin123', label: 'Username' },
    staff:   { cred: 'priya.sharma / staff123', label: 'Username' },
    student: { cred: 'CSE001 / student123', label: 'Roll Number' },
  };

  const forgotLink = document.querySelector('.forgot-link');
  const forgotPanel = document.getElementById('forgot-panel');
  const forgotUsername = document.getElementById('forgot-username');
  const forgotEmail = document.getElementById('forgot-email');
  const forgotNewPw = document.getElementById('forgot-new-password');
  const forgotConfirmPw = document.getElementById('forgot-confirm-password');
  const forgotError = document.getElementById('forgot-error');
  const forgotBackBtn = document.getElementById('forgot-back-btn');
  const forgotSubmitBtn = document.getElementById('forgot-submit-btn');
  const forgotHeader = document.querySelector('#forgot-panel h3');
  const forgotUsernameLabel = document.querySelector('label[for="forgot-username"]');

  function showForgotError(msg) {
    if (!forgotError) return;
    forgotError.textContent = msg;
    forgotError.classList.add('visible');
  }

  function clearForgotError() {
    if (!forgotError) return;
    forgotError.textContent = '';
    forgotError.classList.remove('visible');
  }

  function updateForgotPanel(role) {
    if (forgotHeader) forgotHeader.textContent = role === 'staff' ? 'Reset Staff Password' : 'Reset Student Password';
    if (forgotUsernameLabel) {
      forgotUsernameLabel.textContent = role === 'staff' ? 'Username *' : 'Roll Number *';
    }
    if (forgotUsername) {
      forgotUsername.placeholder = role === 'staff' ? 'Enter your username' : 'CSE001';
    }
  }

  function toggleResetMode(show) {
    if (!forgotPanel) return;
    forgotPanel.style.display = show ? '' : 'none';
    form.style.display = show ? 'none' : '';
    clearForgotError();
    hideError();
  }

  function setRole(role) {
    currentRole = role;
    tabs.forEach(t => t.classList.toggle('active', t.dataset.role === role));
    if (demoCreds) demoCreds.textContent = demosMap[role].cred;
    if (userLabel) userLabel.textContent = demosMap[role].label;
    document.getElementById('username').placeholder = role === 'student' ? 'Enter your Roll Number' : 'Enter your username';
    updateForgotPanel(role);
    if (forgotPanel) forgotPanel.style.display = 'none';
    hideError();
    clearForgotError();
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => setRole(tab.dataset.role));
  });

  forgotLink?.addEventListener('click', (e) => {
    e.preventDefault();
    if (currentRole !== 'student' && currentRole !== 'staff') {
      showError('Forgot password is available for students and staff only. Please select the correct role.');
      return;
    }
    toggleResetMode(true);
  });

  forgotBackBtn?.addEventListener('click', () => toggleResetMode(false));
  forgotSubmitBtn?.addEventListener('click', async () => {
    clearForgotError();

    const username = forgotUsername?.value.trim();
    const email = forgotEmail?.value.trim();
    const newPassword = forgotNewPw?.value || '';
    const confirmPw = forgotConfirmPw?.value || '';

    if (!username || !email || !newPassword || !confirmPw) {
      showForgotError('Please fill in all reset fields.');
      return;
    }
    if (newPassword.length < 6) {
      showForgotError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPw) {
      showForgotError('Passwords do not match.');
      return;
    }

    const result = Auth.resetPassword(username, email, newPassword, currentRole);
    if (!result.success) {
      showForgotError(result.message);
      return;
    }

    Toast.success('Password Reset', 'Your password has been updated successfully.');
    toggleResetMode(false);
    if (forgotUsername) forgotUsername.value = '';
    if (forgotEmail) forgotEmail.value = '';
    if (forgotNewPw) forgotNewPw.value = '';
    if (forgotConfirmPw) forgotConfirmPw.value = '';
  });

  // Toggle password visibility
  const togglePw = document.getElementById('toggle-pw');
  const pwInput  = document.getElementById('password');
  if (togglePw && pwInput) {
    togglePw.addEventListener('click', () => {
      const isText = pwInput.type === 'text';
      pwInput.type = isText ? 'password' : 'text';
      togglePw.textContent = isText ? '👁️' : '🙈';
    });
  }

  // Error helpers
  function showError(msg) {
    const el = document.getElementById('login-error');
    el.textContent = msg;
    el.classList.add('visible');
  }
  function hideError() {
    const el = document.getElementById('login-error');
    el.textContent = '';
    el.classList.remove('visible');
  }

  // Form submit
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const btn = document.getElementById('login-btn');

    if (!username || !password) {
      showError('Please enter both username and password.');
      return;
    }

    // Show loading
    btn.querySelector('.btn-text').textContent = 'Signing in…';
    btn.disabled = true;

    // Simulate network delay
    await new Promise(r => setTimeout(r, 800));

    const result = Auth.login(username, password, currentRole);

    if (!result.success) {
      btn.querySelector('.btn-text').textContent = 'Sign In';
      btn.disabled = false;
      showError(result.message);
      return;
    }

    // Success — redirect
    btn.querySelector('.btn-text').textContent = '✓ Success!';
    const dashMap = {
      admin:   'pages/admin-dashboard.html',
      staff:   'pages/staff-dashboard.html',
      student: 'pages/student-dashboard.html',
    };
    const redirectRole = result.user?.role || currentRole;
    setTimeout(() => {
      window.location.href = dashMap[redirectRole] || dashMap[currentRole];
    }, 500);
  });

  // Toast container ensure
  if (!document.getElementById('toast-container')) {
    const tc = document.createElement('div');
    tc.id = 'toast-container';
    tc.className = 'toast-container';
    document.body.appendChild(tc);
  }

  function setupLogoUpload() {
    const uploadBtn = document.getElementById('upload-logo-btn');
    const fileInput = document.getElementById('college-logo-input');
    const logoImg = document.getElementById('college-logo-img');
    if (!uploadBtn || !fileInput || !logoImg) return;

    const resetBtn = document.getElementById('reset-logo-btn');

    uploadBtn.addEventListener('click', () => fileInput.click());
    resetBtn?.addEventListener('click', () => {
      DB.clearCollegeLogo();
      if (logoImg) logoImg.src = 'iglogo.jpeg';
      Toast.success('Logo Reset', 'College logo has been restored to default.');
    });

    fileInput.addEventListener('change', (event) => {
      const file = event.target?.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        Toast.error('Invalid File', 'Please upload a valid image file.');
        fileInput.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUri = reader.result;
        if (!dataUri) return;
        DB.setCollegeLogo(dataUri);
        logoImg.src = dataUri;
        fileInput.value = '';
        Toast.success('Logo Uploaded', 'Your college logo has been saved permanently.');
      };
      reader.readAsDataURL(file);
    });
  }

  function loadCollegeLogo() {
    const logoImg = document.getElementById('college-logo-img');
    if (!logoImg) return;
    const savedLogo = DB.getCollegeLogo();
    logoImg.src = savedLogo || 'iglogo.jpeg';
  }
})();
