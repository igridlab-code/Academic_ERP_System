<div align="center">

# 🎓 AcademIQ — Academic ERP System

### A Modern Academic ERP Portal for Educational Institutions

[![Stars](https://img.shields.io/github/stars/YOUR-USERNAME/YOUR-REPO?style=for-the-badge&logo=github)](https://github.com/YOUR-USERNAME/YOUR-REPO)
[![HTML5](https://img.shields.io/badge/HTML5-Structure-orange?style=for-the-badge&logo=html5)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-Styling-blue?style=for-the-badge&logo=css3)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-yellow?style=for-the-badge&logo=javascript)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](LICENSE)

[Live Demo](#) • [Report Bug](https://github.com/YOUR-USERNAME/YOUR-REPO/issues) • [Request Feature](https://github.com/YOUR-USERNAME/YOUR-REPO/issues)

</div>

---

## 📋 Table of Contents


- [About](#-about)
- [Features](#-features)
- [Demo Credentials](#-demo-credentials)
- [Technology Stack](#-technology-stack)
- [Installation](#-installation)
- [Screenshots](#-screenshots)
- [Roadmap](#-roadmap)
- [Contributing](#-contributing)
- [Support](#-support)

---

## 🎯 About

**AcademIQ** is a modern, front-end Academic ERP (Enterprise Resource Planning) portal built for **Indra Ganesan College of Engineering**. It streamlines attendance tracking, marks management, timetables, notices, and administrative operations through a clean, role-based dashboard experience — all built with vanilla HTML, CSS, and JavaScript.

### ✨ Why Choose This ERP?

- 🚀 **Lightweight & Fast** - No frameworks or backend required, runs entirely in the browser
- 📊 **Data-Driven Insights** - Live dashboard analytics for students, staff, and admins
- 👥 **Multi-Role Support** - Dedicated interfaces for Admin, Staff, and Student
- 🔒 **Secure Access** - Role-based login with per-user session handling
- 📱 **Responsive Design** - Works seamlessly across desktop and mobile devices

---

## 🚀 Features

### 👨‍💼 Admin Dashboard

<details>
<summary>Click to expand Admin features</summary>

- 📈 **Analytics Dashboard** - Live stats on total students, staff, departments, and average attendance
- 👥 **Staff Management** - Add, update, and manage staff/faculty records
- 🎓 **Student Management** - Full CRUD operations for student records
- 🏛️ **Department Management** - Organize and manage academic departments
- 📅 **Timetable Management** - Configure and view class schedules
- ✅ **Attendance Monitoring** - Track attendance across departments
- 📊 **Marks Management** - View and manage examination results
- 📝 **Registration** - Onboard new students into the system
- 📢 **Notice Board** - Publish and manage institutional notices
- 🗑️ **Recycle Bin** - Recover or permanently remove deleted records

</details>

### 👨‍🏫 Staff Portal

<details>
<summary>Click to expand Staff features</summary>

- 📊 **Staff Dashboard** - Department overview with attendance and subject stats
- ✏️ **Attendance Management** - Mark and update student attendance
- 📝 **Marks Entry** - Add and modify student examination results
- 🗓️ **Timetable View** - View daily class schedule at a glance
- 🟢 **Live Status Updates** - Set current activity (free period, lab, meeting, etc.) visible to admin
- 👤 **Profile Management** - View and update personal staff profile
- 📢 **Notice Board** - View institutional notices

</details>

### 🎓 Student Portal

<details>
<summary>Click to expand Student features</summary>

- 📊 **Personal Dashboard** - Snapshot of attendance %, average score, and grades
- 📅 **My Attendance** - Subject-wise attendance breakdown
- 🎯 **My Marks** - Access examination results and grade report
- 🗓️ **Timetable** - View daily class schedule
- 👤 **My Profile** - View personal and academic details
- 📢 **Notice Board** - Stay updated with institutional announcements

</details>

---

## 🔑 Demo Credentials

### Login Details

| Role | Username | Password |
|------|----------|----------|
| 👨‍💼 **Admin** | `admin` | `admin123` |
| 👨‍🏫 **Staff** | `priya.sharma` | `staff123` |
| 🎓 **Student** | `CSE001` | `student123` |

> ℹ️ Additional staff (`rajesh.kumar`, `anita.verma`, `mohan.das`, `sunita.rao`, etc.) and students (`AIDS001`, `IT001`, `AGRI001`, `BME001`, etc.) are pre-seeded — all staff accounts use `staff123` and all student accounts use `student123`.

---

## 🛠️ Technology Stack

| Category | Technologies |
|----------|-------------|
| **Structure** | HTML5 |
| **Styling** | CSS3 (custom design system, animated backgrounds) |
| **Logic** | Vanilla JavaScript (ES6+) |
| **Data Storage** | Browser `localStorage` (client-side persistence, no backend required) |
| **Fonts** | Google Fonts — Inter & Space Grotesk |

---

## 📥 Installation

### Prerequisites

- ✅ [Git](https://git-scm.com/) - Version control
- ✅ A modern web browser (Chrome, Edge, Firefox)
- ✅ (Optional) [VS Code](https://code.visualstudio.com/) with the **Live Server** extension for local hosting

### Step-by-Step Setup

#### 1️⃣ Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPO.git
cd YOUR-REPO
```

#### 2️⃣ Run the App

Since AcademIQ is a fully static front-end app (no build step, no server required), you can run it in either of two ways:

**Option A: Open directly**
```bash
# Simply open index.html in your browser
```

**Option B: Serve locally (recommended, avoids CORS/file:// quirks)**
```bash
# Using VS Code Live Server extension: right-click index.html → "Open with Live Server"

# OR using Python's built-in server
python -m http.server 8000
```

🎉 **Success!** Visit `http://127.0.0.1:8000` (or your opened file) in your browser and log in with the demo credentials above.

> ⚠️ **Note:** All data (students, staff, attendance, marks, notices, etc.) is stored in your browser's `localStorage`. Clearing browser storage will reset the app to its seeded demo data.

---

## 📸 Screenshots

**Institute Portal Login**
<img width="1919" height="953" alt="Screenshot 2026-07-27 164438" src="https://github.com/user-attachments/assets/21ed82e7-5ad0-4e61-a4fb-7cf34524fceb" />


**Admin Dashboard**
<img width="1919" height="955" alt="Screenshot 2026-07-27 164459" src="https://github.com/user-attachments/assets/d5342543-ce87-4523-a617-474b103b3056" />


**Staff Dashboard**
<img width="1919" height="954" alt="Screenshot 2026-07-27 164547" src="https://github.com/user-attachments/assets/4d78b458-3f78-4a80-bd05-68829db3dfee" />

**Student Dashboard**
<img width="1919" height="954" alt="Screenshot 2026-07-27 164628" src="https://github.com/user-attachments/assets/4e74af7a-f35c-46ad-99f0-1574f688fbcb" />


---

## 🗺️ Roadmap

### ✅ Completed Features

- [x] Multi-role authentication system (Admin / Staff / Student)
- [x] Complete CRUD operations for students, staff, and departments
- [x] Attendance management system
- [x] Marks / result management
- [x] Timetable view and management
- [x] Notice board system
- [x] Recycle bin for deleted records
- [x] Staff live activity status updates
- [x] Profile management for all roles
- [x] Dynamic dashboard analytics
- [x] Responsive design
- [x] Forgot password flow

### 🔜 Upcoming Features

- [ ] Backend integration (Node.js / Django) with a real database
- [ ] Leave application workflow
- [ ] Feedback system between students, staff, and admin
- [ ] Email/SMS notifications
- [ ] Advanced reporting and analytics
- [ ] Online examination module
- [ ] Fee management integration
- [ ] Parent portal

---

## 🤝 Contributing

Contributions make the open-source community an amazing place to learn and create. Any contributions you make are **greatly appreciated**!

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

##  Support the Project

If you find this project helpful, please consider:

- ⭐ **Star this repository** on GitHub
- 🐛 **Report bugs** to help improve the project
- 💡 **Suggest new features** via issues
- 📢 **Share** with fellow developers
- 👨‍💻 **Contribute** to the codebase

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 📞 Contact & Support

Having issues? Need help?

- 🐛 **Issues:** [GitHub Issues](https://github.com/YOUR-USERNAME/YOUR-REPO/issues)
- 💬 **Discussions:** [GitHub Discussions](https://github.com/YOUR-USERNAME/YOUR-REPO/discussions)

---

<div align="center">

**Made with ❤️ for Indra Ganesan College of Engineering**

*If this project helped you, consider giving it a star! ⭐*

</div>
