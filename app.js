// Main App Router, State Management, Real-Time Synchronizer & Firebase Bridge
import { drawWheel, animateSpin } from "./wheel.js";

// Check if Firebase is available and configured
const isMock = () => !window.firebaseConfigured;

// App State
const state = {
  currentUser: null, // Logged in student or admin
  userRole: "public", // "public", "student", "leader", "admin"
  activeView: "landing",
  students: [],
  groups: [],
  projects: [],
  submissions: [],
  announcements: [],
  auditLogs: [],
  selectionSetting: { enabled: false },
  timer: {
    duration: 40,
    startTime: null,
    endTime: null,
    remainingSeconds: 2400,
    status: "idle"
  },
  selectedFilesToUpload: [],
  directoryPage: 1,
  directoryPageSize: 10
};

// Router
class Router {
  constructor() {
    window.addEventListener("hashchange", () => this.handleRoute());
  }

  init() {
    this.handleRoute();
  }

  navigate(view) {
    window.location.hash = `#/${view}`;
  }

  handleRoute() {
    const hash = window.location.hash || "#/landing";
    const route = hash.replace("#/", "");
    
    // Auth Guards
    if (route.startsWith("admin-") || route === "admin-dashboard") {
      if (state.userRole !== "admin") {
        this.navigate("login-admin");
        return;
      }
    } else if (route === "student-dashboard") {
      if (state.userRole !== "student" && state.userRole !== "leader") {
        this.navigate("login");
        return;
      }
    }

    this.setView(route);
  }

  setView(view) {
    state.activeView = view;
    
    // Hide all views
    document.querySelectorAll(".view-section").forEach(s => s.style.display = "none");
    
    // Show target view
    const target = document.getElementById(`view-${view}`);
    if (target) {
      target.style.display = "block";
    }

    // Toggle main app shell wrapper structures
    const sidebar = document.getElementById("app-sidebar");
    const topbar = document.getElementById("app-topbar");
    
    if (view.startsWith("admin-") || view === "admin-dashboard" || view === "student-dashboard") {
      sidebar.style.display = "flex";
      topbar.style.display = "flex";
      
      // Update sidebar active classes
      document.querySelectorAll(".sidebar-menu .menu-item").forEach(item => {
        item.classList.remove("active");
        if (item.getAttribute("data-view") === view) {
          item.classList.add("active");
        }
      });
      
      // Set topbar title
      const titleEl = document.getElementById("topbar-title");
      if (view === "student-dashboard") {
        titleEl.textContent = "Student Portal Workspace";
      } else {
        const titleMap = {
          "admin-dashboard": "Admin Overview Dashboard",
          "admin-students": "Student Database Management",
          "admin-groups": "Group Allocation Configuration",
          "admin-projects": "Project Specification Library",
          "admin-submissions": "Project Review & Grading Console"
        };
        titleEl.textContent = titleMap[view] || "Administration Console";
      }
    } else {
      sidebar.style.display = "none";
      topbar.style.display = "none";
    }

    // Render specific view assets
    this.onViewRender(view);
  }

  onViewRender(view) {
    switch (view) {
      case "landing":
        renderLandingStats();
        renderAnnouncements();
        renderLeaderboards();
        break;
      case "directory":
        state.directoryPage = 1;
        renderStudentDirectory();
        break;
      case "student-dashboard":
        renderStudentDashboard();
        renderAnnouncements();
        renderLeaderboards();
        break;
      case "admin-dashboard":
        renderAdminDashboard();
        renderAnnouncements();
        renderAuditLogs();
        break;
      case "admin-students":
        renderAdminStudentsTable();
        break;
      case "admin-groups":
        renderAdminGroups();
        break;
      case "admin-projects":
        renderAdminProjects();
        break;
      case "admin-submissions":
        renderAdminGrading();
        break;
      case "login":
        document.getElementById("login-heading").textContent = "Student Portal Login";
        document.getElementById("login-subheading").textContent = "Enter your Registration Number to proceed.";
        break;
      case "login-admin":
        document.getElementById("login-heading").textContent = "Administrator Login";
        document.getElementById("login-subheading").textContent = "Enter admin credentials to manage the competition.";
        break;
    }
  }
}

// APP INITIALIZATION
document.addEventListener("DOMContentLoaded", () => {
  window.router = new Router();
  
  // Setup Sidebar Toggle for mobile/tablets
  const toggleBtn = document.getElementById("sidebar-toggle");
  const sidebar = document.getElementById("app-sidebar");
  if (toggleBtn && sidebar) {
    toggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      sidebar.classList.toggle("open");
    });
    
    document.addEventListener("click", () => {
      sidebar.classList.remove("open");
    });
  }

  // Restore Session
  const savedUser = localStorage.getItem("session_user");
  const savedRole = localStorage.getItem("session_role");
  if (savedUser && savedRole) {
    state.currentUser = JSON.parse(savedUser);
    state.userRole = savedRole;
    updateUserMetaView();
  }

  // Set Firebase banner visibility
  const banner = document.getElementById("firebase-config-alert");
  if (banner) banner.style.display = isMock() ? "block" : "none";

  // Bind forms and directories listeners
  setupLoginForm();
  setupStudentManualForm();
  setupTimerInterval();
  setupRealtimeListeners();
  setupFileUploadZone();
  setupAdminDashboardForms();
  setupDirectoryPagination();

  // Load router
  window.router.init();

  // Remove loading overlay
  hideLoading();
});

// LOADERS
function showLoading(msg = "Processing...") {
  const overlay = document.getElementById("loading-overlay");
  const msgEl = document.getElementById("loading-message");
  if (overlay) {
    msgEl.textContent = msg;
    overlay.classList.add("active");
  }
}

function hideLoading() {
  const overlay = document.getElementById("loading-overlay");
  if (overlay) overlay.classList.remove("active");
}

// REALTIME DATABASE SYNCHRONIZERS
function setupRealtimeListeners() {
  if (isMock()) {
    // Listen to local storage update events
    window.addEventListener("mock_update", (e) => {
      syncMockData(e.detail.key);
    });
    // Trigger initial syncs
    syncMockData("all");
  } else {
    // Firebase Firestore Live Queries
    const { onSnapshot, collection } = window.dbHelpers;
    const db = window.db;
    
    onSnapshot(collection(db, "students"), (snap) => {
      state.students = snap.docs.map(d => d.data());
      updateActiveViewRenders();
    });

    onSnapshot(collection(db, "groups"), (snap) => {
      state.groups = snap.docs.map(d => d.data());
      updateActiveViewRenders();
    });

    onSnapshot(collection(db, "projects"), (snap) => {
      state.projects = snap.docs.map(d => d.data());
      updateActiveViewRenders();
    });

    onSnapshot(collection(db, "submissions"), (snap) => {
      state.submissions = snap.docs.map(d => d.data());
      updateActiveViewRenders();
    });

    onSnapshot(collection(db, "announcements"), (snap) => {
      state.announcements = snap.docs.map(d => d.data()).sort((a,b) => b.timestamp - a.timestamp);
      updateActiveViewRenders();
    });

    onSnapshot(collection(db, "auditLogs"), (snap) => {
      state.auditLogs = snap.docs.map(d => d.data()).sort((a,b) => b.timestamp - a.timestamp);
      updateActiveViewRenders();
    });

    // Competition settings and Timer
    onSnapshot(collection(db, "settings"), (snap) => {
      snap.forEach(doc => {
        if (doc.id === "project_selection") {
          state.selectionSetting = doc.data();
        }
      });
      updateActiveViewRenders();
    });

    onSnapshot(collection(db, "competitionTimer"), (snap) => {
      snap.forEach(doc => {
        if (doc.id === "timer_state") {
          state.timer = doc.data();
        }
      });
      updateActiveViewRenders();
    });
  }
}

// Sync Mock data fields
function syncMockData(key) {
  if (key === "all" || key === "students") {
    state.students = JSON.parse(localStorage.getItem("mock_students") || "[]");
  }
  if (key === "all" || key === "groups") {
    state.groups = JSON.parse(localStorage.getItem("mock_groups") || "[]");
  }
  if (key === "all" || key === "projects") {
    state.projects = JSON.parse(localStorage.getItem("mock_projects") || "[]");
  }
  if (key === "all" || key === "submissions") {
    state.submissions = JSON.parse(localStorage.getItem("mock_submissions") || "[]");
  }
  if (key === "all" || key === "announcements") {
    state.announcements = JSON.parse(localStorage.getItem("mock_announcements") || "[]").sort((a,b) => b.timestamp - a.timestamp);
  }
  if (key === "all" || key === "auditLogs") {
    state.auditLogs = JSON.parse(localStorage.getItem("mock_audit_logs") || "[]").sort((a,b) => b.timestamp - a.timestamp);
  }
  if (key === "all" || key === "settings") {
    state.selectionSetting.enabled = localStorage.getItem("mock_selection_enabled") === "true";
  }
  if (key === "all" || key === "timer") {
    state.timer = JSON.parse(localStorage.getItem("mock_timer") || JSON.stringify({
      duration: 40,
      startTime: null,
      endTime: null,
      remainingSeconds: 2400,
      status: "idle"
    }));
  }
  updateActiveViewRenders();
}

function updateActiveViewRenders() {
  window.router.onViewRender(state.activeView);
}

// LOGIN FLOW
function setupLoginForm() {
  const form = document.getElementById("login-form");
  const input = document.getElementById("login-reg-num");
  const errorDiv = document.getElementById("login-error");
  
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorDiv.style.display = "none";
      const val = input.value.trim();

      if (state.activeView === "login-admin") {
        // Admin credentials verification
        const adminId = val.toLowerCase();
        if (adminId === "admin@nocen.ent221") {
          loginSuccess({ regNumber: "admin@nocen.ent221", fullName: "Default Administrator" }, "admin");
        } else {
          showLoading("Checking credentials...");
          try {
            let matchedAdmin = null;
            if (isMock()) {
              const mockAdmins = JSON.parse(localStorage.getItem("mock_admins") || "[]");
              matchedAdmin = mockAdmins.find(a => a.regNumber.toLowerCase() === adminId);
            } else {
              const { doc, getDoc } = window.dbHelpers;
              const snap = await getDoc(doc(window.db, "admins", adminId));
              if (snap.exists()) matchedAdmin = snap.data();
            }
            
            if (matchedAdmin) {
              loginSuccess(matchedAdmin, "admin");
            } else {
              errorDiv.textContent = "Invalid administrator registration number.";
              errorDiv.style.display = "block";
            }
          } catch (err) {
            errorDiv.textContent = err.message;
            errorDiv.style.display = "block";
          } finally {
            hideLoading();
          }
        }
      } else {
        // Student login check
        const match = state.students.find(s => s.regNumber.toLowerCase() === val.toLowerCase());
        if (match) {
          loginSuccess(match, match.isLeader ? "leader" : "student");
        } else {
          errorDiv.textContent = "Registration number not found in student list.";
          errorDiv.style.display = "block";
        }
      }
    });
  }

  // Logout binder
  document.getElementById("btn-logout").onclick = async () => {
    const regNum = state.currentUser ? (state.currentUser.regNumber || state.currentUser.id) : "unknown";
    await window.adminHelpers.writeAuditLog("logout", `User logged out`, regNum);
    localStorage.removeItem("session_user");
    localStorage.removeItem("session_role");
    state.currentUser = null;
    state.userRole = "public";
    updateUserMetaView();
    window.router.navigate("landing");
  };
}

async function loginSuccess(user, role) {
  state.currentUser = user;
  state.userRole = role;
  
  localStorage.setItem("session_user", JSON.stringify(user));
  localStorage.setItem("session_role", role);
  
  updateUserMetaView();
  
  const regNum = user.regNumber || user.id || "admin";
  await window.adminHelpers.writeAuditLog("login", `User logged in as ${role}`, regNum);

  if (role === "admin") {
    window.router.navigate("admin-dashboard");
  } else {
    syncUserRecord();
    window.router.navigate("student-dashboard");
  }
}

function syncUserRecord() {
  if (state.userRole === "admin") return;
  const match = state.students.find(s => s.regNumber === state.currentUser.regNumber);
  if (match) {
    state.currentUser = match;
    state.userRole = match.isLeader ? "leader" : "student";
    localStorage.setItem("session_user", JSON.stringify(match));
    localStorage.setItem("session_role", state.userRole);
  }
}

function updateUserMetaView() {
  const sidebar = document.getElementById("app-sidebar");
  const stdMenu = document.getElementById("sidebar-student-menu");
  const admMenu = document.getElementById("sidebar-admin-menu");
  const userLabel = document.getElementById("sidebar-user-name");
  const roleLabel = document.getElementById("sidebar-user-role");

  if (state.userRole === "admin") {
    stdMenu.style.display = "none";
    admMenu.style.display = "flex";
    userLabel.textContent = "Administrator";
    roleLabel.textContent = "Coordinator";
  } else if (state.userRole !== "public") {
    syncUserRecord();
    stdMenu.style.display = "flex";
    admMenu.style.display = "none";
    userLabel.textContent = state.currentUser.fullName;
    roleLabel.textContent = state.userRole === "leader" ? "Team Leader" : "Student";
  }
}

function toggleLoginRole() {
  const toggleLink = document.getElementById("login-toggle-role");
  if (state.activeView === "login") {
    window.router.navigate("login-admin");
    toggleLink.textContent = "Access Student Portal Dashboard";
  } else {
    window.router.navigate("login");
    toggleLink.textContent = "Access Administrator Dashboard";
  }
}

// TIMER COUNTDOWN LOOP
function setupTimerInterval() {
  setInterval(() => {
    if (state.timer.status === "running") {
      const now = Date.now();
      let diff = Math.max(0, Math.round((state.timer.endTime - now) / 1000));
      
      // Auto submission lock check
      if (diff <= 0) {
        state.timer.status = "stopped";
        state.timer.remainingSeconds = 0;
        if (isMock()) {
          localStorage.setItem("mock_timer", JSON.stringify(state.timer));
          syncMockData("timer");
        }
      } else {
        state.timer.remainingSeconds = diff;
      }
      
      renderTimerClock(diff);
    } else {
      renderTimerClock(state.timer.remainingSeconds);
    }
  }, 1000);
}

function renderTimerClock(totalSeconds) {
  const clockEl = document.getElementById("topbar-timer");
  const studentClockEl = document.getElementById("student-timer-display");
  const adminClockEl = document.getElementById("admin-timer-display");
  
  const h = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  const clockStr = `${h}:${m}:${s}`;
  
  if (clockEl) {
    clockEl.textContent = clockStr;
    if (totalSeconds < 300 && totalSeconds > 0) {
      clockEl.classList.add("active");
    } else {
      clockEl.classList.remove("active");
    }
  }
  
  if (studentClockEl) studentClockEl.textContent = clockStr;
  if (adminClockEl) adminClockEl.textContent = clockStr;

  // Toggle Submission Lock Overlay Forms
  const formEl = document.getElementById("submission-form-container");
  const lockEl = document.getElementById("submission-lock-banner");
  if (formEl && lockEl) {
    if (totalSeconds <= 0 && state.timer.status !== "idle") {
      formEl.style.display = "none";
      lockEl.style.display = "block";
    } else {
      formEl.style.display = "block";
      lockEl.style.display = "none";
    }
  }
}

// RENDERING: HERO & STATS
function renderLandingStats() {
  document.getElementById("stat-students").textContent = state.students.length;
  document.getElementById("stat-groups").textContent = state.groups.length;
  document.getElementById("stat-projects").textContent = state.projects.length;
  document.getElementById("stat-submitted-projects").textContent = state.submissions.length;
}

// RENDERING: DIRECTORY WITH PAGINATION
function renderStudentDirectory() {
  const query = document.getElementById("directory-search").value.toLowerCase();
  const body = document.getElementById("directory-table-body");
  body.innerHTML = "";
  
  let matches = state.students;
  if (query) {
    matches = matches.filter(s => 
      s.fullName.toLowerCase().includes(query) || 
      s.regNumber.toLowerCase().includes(query)
    );
  }

  document.getElementById("directory-count").textContent = matches.length;

  const totalPages = Math.max(1, Math.ceil(matches.length / state.directoryPageSize));
  if (state.directoryPage > totalPages) state.directoryPage = totalPages;

  // Pagination display
  document.getElementById("directory-page-info").textContent = `Page ${state.directoryPage} of ${totalPages}`;
  document.getElementById("btn-directory-prev").disabled = state.directoryPage === 1;
  document.getElementById("btn-directory-next").disabled = state.directoryPage === totalPages;

  if (matches.length === 0) {
    body.innerHTML = `<tr><td colspan="3" style="text-align: center; color: var(--text-secondary);">No registered students found matching filter.</td></tr>`;
    return;
  }

  // Get current page bounds
  const startIdx = (state.directoryPage - 1) * state.directoryPageSize;
  const endIdx = startIdx + state.directoryPageSize;
  const pageData = matches.slice(startIdx, endIdx);

  pageData.forEach(s => {
    const groupName = s.groupId ? `Group ${s.groupId.replace("group_", "")}` : "Not Enrolled";
    const groupBadgeClass = s.groupId ? "badge-info" : "badge-warning";
    const leaderText = s.isLeader ? " (Leader)" : "";
    
    body.innerHTML += `
      <tr>
        <td style="font-weight: 600;">${s.fullName}</td>
        <td><code>${s.regNumber}</code></td>
        <td><span class="badge ${groupBadgeClass}">${groupName}${leaderText}</span></td>
      </tr>
    `;
  });
}

function setupDirectoryPagination() {
  const searchInput = document.getElementById("directory-search");
  if (searchInput) {
    searchInput.oninput = () => {
      state.directoryPage = 1;
      renderStudentDirectory();
    };
  }

  const btnPrev = document.getElementById("btn-directory-prev");
  const btnNext = document.getElementById("btn-directory-next");
  if (btnPrev && btnNext) {
    btnPrev.onclick = () => {
      if (state.directoryPage > 1) {
        state.directoryPage--;
        renderStudentDirectory();
      }
    };
    btnNext.onclick = () => {
      if (state.directoryPage < Math.ceil(state.students.length / state.directoryPageSize)) {
        state.directoryPage++;
        renderStudentDirectory();
      }
    };
  }
}

// RENDERING: ANNOUNCEMENTS
function renderAnnouncements() {
  const publicList = document.getElementById("public-announcements-list");
  const studentList = document.getElementById("student-announcements-list");
  const adminList = document.getElementById("admin-announcements-list");

  const buildHTML = (ann, showDelete = false) => {
    const dateStr = new Date(ann.timestamp).toLocaleString();
    const deleteBtn = showDelete ? `<button class="btn btn-secondary" style="padding: 4px 8px; font-size: 0.75rem; background: rgba(255, 62, 62, 0.1); border-color: var(--accent-red); color: var(--accent-red);" onclick="window.adminHelpers.removeAnnouncementClick('${ann.id}')">Delete</button>` : "";
    return `
      <div class="material-card" style="padding: 16px; border-left: 4px solid var(--accent-red); display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;">
          <h4 style="font-weight: 700; font-size: 1rem; color: #fff;">${ann.title}</h4>
          <span style="font-size: 0.75rem; color: var(--text-secondary); white-space: nowrap;">${dateStr}</span>
        </div>
        <p style="font-size: 0.9rem; color: var(--text-secondary); line-height: 1.4; word-break: break-word;">${ann.message}</p>
        ${deleteBtn}
      </div>
    `;
  };

  const activeAnnouncements = state.announcements;

  if (publicList) {
    publicList.innerHTML = activeAnnouncements.length === 0 ? `<p style="color: var(--text-secondary); text-align: center;">No competition notices currently posted.</p>` : activeAnnouncements.map(a => buildHTML(a)).join("");
  }
  if (studentList) {
    studentList.innerHTML = activeAnnouncements.length === 0 ? `<p style="color: var(--text-secondary); text-align: center; padding: 20px 0;">No notices active.</p>` : activeAnnouncements.map(a => buildHTML(a)).join("");
  }
  if (adminList) {
    adminList.innerHTML = activeAnnouncements.length === 0 ? `<p style="color: var(--text-secondary); text-align: center; padding: 20px 0;">No notices created.</p>` : activeAnnouncements.map(a => buildHTML(a, true)).join("");
  }
}

// RENDERING: LEADERBOARD
function renderLeaderboards() {
  const publicBody = document.getElementById("public-leaderboard-body");
  const studentBody = document.getElementById("student-leaderboard-body");

  const buildRows = () => {
    if (state.groups.length === 0) {
      return `<tr><td colspan="4" style="text-align: center; color: var(--text-secondary);">No active group registrations.</td></tr>`;
    }

    return state.groups.map(g => {
      const project = state.projects.find(p => p.id === g.projectId);
      const sub = state.submissions.find(s => s.groupId === g.id);

      const projName = project ? project.name : "Waiting Allocation";
      
      let submissionText = "Pending";
      let submissionBadge = "badge-warning";
      if (g.submissionStatus === "submitted" || g.submissionStatus === "graded") {
        submissionText = "Submitted";
        submissionBadge = "badge-info";
      }

      let gradeText = "Not Graded";
      let gradeBadge = "badge-warning";
      if (g.submissionStatus === "graded" && sub) {
        gradeText = sub.grade === "PASS" ? "PASS ✅" : "REDO 🔄";
        gradeBadge = sub.grade === "PASS" ? "badge-success" : "badge-danger";
      }

      return `
        <tr>
          <td><strong>${g.name}</strong></td>
          <td>${projName}</td>
          <td><span class="badge ${submissionBadge}">${submissionText}</span></td>
          <td><span class="badge ${gradeBadge}">${gradeText}</span></td>
        </tr>
      `;
    }).join("");
  };

  if (publicBody) publicBody.innerHTML = buildRows();
  if (studentBody) studentBody.innerHTML = buildRows();
}

// RENDERING: AUDIT LOGS IN ADMIN DASHBOARD
function renderAuditLogs() {
  const logsEl = document.getElementById("admin-audit-logs");
  if (!logsEl) return;

  if (state.auditLogs.length === 0) {
    logsEl.innerHTML = `<div>[SYSTEM] No log traces recorded.</div>`;
    return;
  }

  logsEl.innerHTML = state.auditLogs.map(l => {
    const timeStr = new Date(l.timestamp).toLocaleTimeString();
    return `<div>[${timeStr}] [${l.user}] <strong>${l.action.toUpperCase()}</strong>: ${l.details}</div>`;
  }).join("");
}

// RENDERING: STUDENT PORTAL WORKSPACE
function renderStudentDashboard() {
  syncUserRecord();
  const user = state.currentUser;
  
  document.getElementById("student-dash-role").textContent = user.isLeader ? "Team Leader" : "Member";
  
  const group = state.groups.find(g => g.id === user.groupId);
  const grpLabel = document.getElementById("student-dash-group-name");
  
  const noGroupScreen = document.getElementById("student-no-group-screen");
  const activeGroupPanel = document.getElementById("student-active-group-panel");

  if (!group) {
    grpLabel.textContent = "Not Selected";
    document.getElementById("student-dash-sub-status").textContent = "Pending Group";
    document.getElementById("student-dash-project-status").textContent = "Pending Group";
    
    noGroupScreen.style.display = "block";
    activeGroupPanel.style.display = "none";
    
    renderGroupSelectionSlots();
  } else {
    grpLabel.textContent = group.name;
    noGroupScreen.style.display = "none";
    activeGroupPanel.style.display = "grid";
    
    document.getElementById("my-group-name").textContent = group.name;
    
    // Member details list
    const members = state.students.filter(s => s.groupId === group.id);
    document.getElementById("my-group-count").textContent = members.length;
    const memContainer = document.getElementById("my-group-members-list");
    memContainer.innerHTML = "";
    members.forEach(m => {
      const leaderTag = m.isLeader ? `<span class="badge badge-danger">Leader</span>` : `<span class="badge badge-info">Member</span>`;
      memContainer.innerHTML += `
        <div class="file-item" style="border-left: 3px solid var(--accent-red);">
          <div>
            <div style="font-weight:600; font-size:0.95rem;">${m.fullName}</div>
            <div style="font-size:0.8rem; color:var(--text-secondary);"><code>${m.regNumber}</code></div>
          </div>
          ${leaderTag}
        </div>
      `;
    });

    // Project allocation checks
    const project = state.projects.find(p => p.id === group.projectId);
    const projLabel = document.getElementById("student-dash-project-status");
    const projBadge = document.getElementById("student-project-badge");
    const projectInfo = document.getElementById("student-project-info");
    const projectUnassigned = document.getElementById("student-project-unassigned");
    const wheelBlock = document.getElementById("leader-wheel-block");
    const submitPanel = document.getElementById("submission-panel");

    if (project) {
      projLabel.textContent = project.name;
      projBadge.textContent = project.difficulty;
      projBadge.className = `badge ${project.difficulty === 'Hard' ? 'badge-danger' : project.difficulty === 'Medium' ? 'badge-warning' : 'badge-success'}`;
      
      projectInfo.style.display = "block";
      projectUnassigned.style.display = "none";
      wheelBlock.style.display = "none";
      submitPanel.style.display = "block";

      document.getElementById("project-detail-name").textContent = project.name;
      document.getElementById("project-detail-desc").textContent = project.description;
      document.getElementById("project-detail-objectives").innerHTML = project.objectives.map(o => `<li>${o}</li>`).join("");
      document.getElementById("project-detail-deliverables").textContent = project.deliverables.join(", ");
      
      const compDiv = document.getElementById("project-detail-components");
      compDiv.innerHTML = project.components.map(c => `<span class="project-pill">${c}</span>`).join("");
      
      const resDiv = document.getElementById("project-detail-resources");
      resDiv.innerHTML = project.resources.map(r => `<a href="${r}" target="_blank" class="project-pill" style="color: var(--accent-red); font-weight:600;">${r.replace(/^https?:\/\//, '')}</a>`).join("");
    } else {
      projLabel.textContent = "Unallocated";
      projBadge.textContent = "Pending";
      projBadge.className = "badge badge-warning";
      
      projectInfo.style.display = "none";
      projectUnassigned.style.display = "block";
      submitPanel.style.display = "none";

      if (state.selectionSetting.enabled && user.isLeader) {
        wheelBlock.style.display = "block";
        projectUnassigned.style.display = "none";
        
        const unassigned = state.projects.filter(p => !p.isAssigned);
        drawWheel(unassigned);
        
        document.getElementById("btn-spin-wheel").onclick = () => {
          triggerWheelSpin(unassigned, group.id);
        };
      } else {
        wheelBlock.style.display = "none";
        projectUnassigned.style.display = "block";
        const waitMsg = document.getElementById("project-wait-message");
        if (state.selectionSetting.enabled) {
          waitMsg.textContent = "Your team leader must access this dashboard to spin the project assignment wheel.";
        } else {
          waitMsg.textContent = "Project selection wheel is currently disabled by the administrator.";
        }
      }
    }

    // Submission configuration status
    const submission = state.submissions.find(s => s.groupId === group.id);
    const subLabel = document.getElementById("student-dash-sub-status");
    
    const leadControls = document.getElementById("leader-submission-controls");
    const memControls = document.getElementById("member-submission-status");

    if (submission) {
      const statusLabel = submission.grade ? `${submission.grade === 'PASS' ? '✅ Passed' : '🔄 Redo Required'}` : "✅ Submitted";
      subLabel.textContent = statusLabel;
      
      const gradeDiv = document.getElementById("student-grading-display");
      const gradeBadge = document.getElementById("student-grade-badge");
      const gradeFeedback = document.getElementById("student-grade-feedback");

      if (submission.grade) {
        gradeDiv.style.display = "block";
        gradeBadge.textContent = `${submission.grade} ${submission.grade === 'PASS' ? '✅' : '🔄'}`;
        gradeBadge.className = `badge ${submission.grade === 'PASS' ? 'badge-success' : 'badge-danger'}`;
        gradeFeedback.textContent = submission.feedback || "No feedback comments saved.";
      } else {
        gradeDiv.style.display = "none";
      }

      if (user.isLeader && submission.grade !== "REDO") {
        leadControls.style.display = "none";
        memControls.style.display = "block";
      } else if (user.isLeader) {
        leadControls.style.display = "block";
        memControls.style.display = "none";
      } else {
        leadControls.style.display = "none";
        memControls.style.display = "block";
      }

      document.getElementById("member-sub-badge").textContent = "Submission Complete";
      document.getElementById("member-sub-badge").className = "badge badge-success";
      document.getElementById("member-sub-info").textContent = "Your project files have been successfully uploaded for grading.";
      
      const fileList = document.getElementById("member-submitted-files");
      fileList.innerHTML = submission.files.map(f => `<li><a href="${f.url}" target="_blank" style="color:var(--accent-red); font-weight:500;">${f.name}</a></li>`).join("");
      
      const videoEl = document.getElementById("member-submitted-video");
      if (submission.videoLink) {
        videoEl.innerHTML = `Video Demo: <a href="${submission.videoLink}" target="_blank" style="color:var(--accent-red); font-weight:500;">Link</a>`;
      } else {
        videoEl.textContent = "";
      }
      document.getElementById("member-submission-details").style.display = "block";
    } else {
      subLabel.textContent = "⏳ Pending";
      document.getElementById("student-grading-display").style.display = "none";
      document.getElementById("member-submission-details").style.display = "none";

      if (user.isLeader) {
        leadControls.style.display = "block";
        memControls.style.display = "none";
      } else {
        leadControls.style.display = "none";
        memControls.style.display = "block";
        document.getElementById("member-sub-badge").textContent = "No Submission Yet";
        document.getElementById("member-sub-badge").className = "badge badge-warning";
        document.getElementById("member-sub-info").textContent = "Only the Group Leader can upload project files and submit URLs.";
      }
    }
  }
}

// GROUP SELECTION GRID FILL
function renderGroupSelectionSlots() {
  const container = document.getElementById("group-selection-grid");
  container.innerHTML = "";
  
  state.groups.forEach(g => {
    const enrollments = state.students.filter(s => s.groupId === g.id);
    const slotsLeft = g.maxSize - enrollments.length;
    const isFull = slotsLeft <= 0;
    
    const card = document.createElement("div");
    card.className = "material-card";
    card.style.textAlign = "center";
    card.style.padding = "16px";
    
    card.innerHTML = `
      <div style="font-weight: 700; font-size: 1.15rem; margin-bottom: 6px;">${g.name}</div>
      <div style="font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 16px;">
        ${enrollments.length} / ${g.maxSize} Members
      </div>
      <button class="btn btn-primary" style="width: 100%; font-size: 0.85rem;" ${isFull ? 'disabled' : ''}>
        ${isFull ? 'Full capacity' : 'Join Group'}
      </button>
    `;

    if (!isFull) {
      card.querySelector("button").onclick = () => joinGroup(g.id);
    }
    container.appendChild(card);
  });
}

async function joinGroup(groupId) {
  showLoading("Enrolling into group...");
  try {
    const user = state.currentUser;
    
    if (isMock()) {
      let mockStudents = JSON.parse(localStorage.getItem("mock_students") || "[]");
      const idx = mockStudents.findIndex(s => s.id === user.id);
      if (idx !== -1) {
        mockStudents[idx].groupId = groupId;
        localStorage.setItem("mock_students", JSON.stringify(mockStudents));
        await window.adminHelpers.writeAuditLog("student_joined_group", `Student ${user.fullName} joined group ${groupId}`, user.regNumber);
        syncMockData("students");
      }
    } else {
      const { doc, updateDoc } = window.dbHelpers;
      await updateDoc(doc(window.db, "students", user.id), { groupId });
      await window.adminHelpers.writeAuditLog("student_joined_group", `Student ${user.fullName} joined group ${groupId}`, user.regNumber);
    }
    
    syncUserRecord();
    renderStudentDashboard();
  } catch (err) {
    alert(err.message);
  } finally {
    hideLoading();
  }
}

// PROJECT ALLOCATION WHEEL TRIGGER
async function triggerWheelSpin(unassignedList, groupId) {
  if (unassignedList.length === 0) {
    alert("No projects available to spin.");
    return;
  }

  const spinIndex = Math.floor(Math.random() * unassignedList.length);
  const targetProject = unassignedList[spinIndex];

  document.getElementById("btn-spin-wheel").disabled = true;
  showLoading("Spinning Project Wheel...");
  
  animateSpin(unassignedList, targetProject.id, async () => {
    try {
      if (isMock()) {
        let mockGroups = JSON.parse(localStorage.getItem("mock_groups") || "[]");
        let mockProjects = JSON.parse(localStorage.getItem("mock_projects") || "[]");
        
        mockGroups = mockGroups.map(g => {
          if (g.id === groupId) g.projectId = targetProject.id;
          return g;
        });

        mockProjects = mockProjects.map(p => {
          if (p.id === targetProject.id) p.isAssigned = true;
          return p;
        });

        localStorage.setItem("mock_groups", JSON.stringify(mockGroups));
        localStorage.setItem("mock_projects", JSON.stringify(mockProjects));
        
        await window.adminHelpers.writeAuditLog("project_allocated", `Group ${groupId} allocated project: ${targetProject.name}`, state.currentUser.regNumber);
        syncMockData("groups");
        syncMockData("projects");
      } else {
        const { doc, runTransaction } = window.dbHelpers;
        await runTransaction(window.db, async (transaction) => {
          const groupRef = doc(window.db, "groups", groupId);
          const projectRef = doc(window.db, "projects", targetProject.id);

          transaction.update(groupRef, { projectId: targetProject.id });
          transaction.update(projectRef, { isAssigned: true });
        });
        await window.adminHelpers.writeAuditLog("project_allocated", `Group ${groupId} allocated project: ${targetProject.name}`, state.currentUser.regNumber);
      }
      
      document.getElementById("wheel-result-container").style.display = "flex";
      document.getElementById("wheel-result-name").textContent = targetProject.name;
      
      setTimeout(() => {
        hideLoading();
        renderStudentDashboard();
      }, 2500);

    } catch (err) {
      alert("Allocation error: " + err.message);
      hideLoading();
      document.getElementById("btn-spin-wheel").disabled = false;
    }
  });
}

// UPLOAD SUBMISSION
function setupFileUploadZone() {
  const dropzone = document.getElementById("file-dropzone");
  const input = document.getElementById("submission-file-input");
  
  if (!dropzone) return;

  dropzone.onclick = () => input.click();

  dropzone.ondragover = (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  };

  dropzone.ondragleave = () => {
    dropzone.classList.remove("dragover");
  };

  dropzone.ondrop = (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer.files.length > 0) {
      handleFilesSelected(e.dataTransfer.files);
    }
  };

  input.onchange = () => {
    if (input.files.length > 0) {
      handleFilesSelected(input.files);
    }
  };

  document.getElementById("btn-submit-project").onclick = submitProjectFiles;
}

function handleFilesSelected(files) {
  const list = document.getElementById("selected-files-list");
  list.innerHTML = "";
  state.selectedFilesToUpload = [];

  Array.from(files).forEach((file, index) => {
    state.selectedFilesToUpload.push(file);
    list.innerHTML += `
      <div class="file-item" id="upload-file-${index}">
        <span class="file-item-name">${file.name}</span>
        <button class="file-item-remove" onclick="window.appHelpers.removeUploadFile(${index})">Remove</button>
      </div>
    `;
  });
}

function removeUploadFile(index) {
  state.selectedFilesToUpload.splice(index, 1);
  const el = document.getElementById(`upload-file-${index}`);
  if (el) el.remove();
}

async function submitProjectFiles() {
  const user = state.currentUser;
  const videoLink = document.getElementById("submission-video-link").value.trim();

  if (state.selectedFilesToUpload.length === 0) {
    alert("Please select or drop at least one project deliverable file.");
    return;
  }

  showLoading("Uploading submission...");
  try {
    const uploadedFilesMeta = [];

    if (isMock()) {
      state.selectedFilesToUpload.forEach(file => {
        uploadedFilesMeta.push({
          name: file.name,
          url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
          type: file.type
        });
      });
      
      let mockSubmissions = JSON.parse(localStorage.getItem("mock_submissions") || "[]");
      let mockGroups = JSON.parse(localStorage.getItem("mock_groups") || "[]");

      const submission = {
        id: user.groupId,
        groupId: user.groupId,
        submittedBy: user.regNumber,
        submittedAt: Date.now(),
        files: uploadedFilesMeta,
        videoLink: videoLink,
        grade: null,
        feedback: ""
      };

      const idx = mockSubmissions.findIndex(s => s.groupId === user.groupId);
      if (idx !== -1) {
        mockSubmissions[idx] = submission;
      } else {
        mockSubmissions.push(submission);
      }

      mockGroups = mockGroups.map(g => {
        if (g.id === user.groupId) g.submissionStatus = "submitted";
        return g;
      });

      localStorage.setItem("mock_submissions", JSON.stringify(mockSubmissions));
      localStorage.setItem("mock_groups", JSON.stringify(mockGroups));

      await window.adminHelpers.writeAuditLog("project_submitted", `Group ${user.groupId} submitted files & video demo link`, user.regNumber);
      syncMockData("submissions");
      syncMockData("groups");

    } else {
      const { ref, uploadBytes, getDownloadURL } = window.storageHelpers;
      const { doc, setDoc, updateDoc } = window.dbHelpers;

      for (const file of state.selectedFilesToUpload) {
        const fileRef = ref(window.storage, `submissions/${user.groupId}/${file.name}`);
        const uploadSnap = await uploadBytes(fileRef, file);
        const url = await getDownloadURL(uploadSnap.ref);
        uploadedFilesMeta.push({
          name: file.name,
          url,
          type: file.type
        });
      }

      const subRef = doc(window.db, "submissions", user.groupId);
      await setDoc(subRef, {
        id: user.groupId,
        groupId: user.groupId,
        submittedBy: user.regNumber,
        submittedAt: Date.now(),
        files: uploadedFilesMeta,
        videoLink: videoLink,
        grade: null,
        feedback: ""
      });

      await updateDoc(doc(window.db, "groups", user.groupId), {
        submissionStatus: "submitted"
      });

      await window.adminHelpers.writeAuditLog("project_submitted", `Group ${user.groupId} submitted files & video demo link`, user.regNumber);
    }

    alert("Project submission uploaded successfully!");
    state.selectedFilesToUpload = [];
    document.getElementById("selected-files-list").innerHTML = "";
    document.getElementById("submission-video-link").value = "";
    renderStudentDashboard();

  } catch (err) {
    alert("Submission failed: " + err.message);
  } finally {
    hideLoading();
  }
}

// RENDERING: ADMIN DASHBOARD OVERVIEW
function renderAdminDashboard() {
  const students = state.students;
  const groups = state.groups;
  const projects = state.projects;
  const submissions = state.submissions;

  // Stats Counters
  document.getElementById("admin-stat-students").textContent = students.length;
  document.getElementById("admin-stat-groups").textContent = groups.length;
  document.getElementById("admin-stat-projects").textContent = projects.length;
  document.getElementById("admin-stat-assigned").textContent = projects.filter(p => p.isAssigned).length;
  document.getElementById("admin-stat-submitted").textContent = submissions.length;
  document.getElementById("admin-stat-pending").textContent = groups.filter(g => g.submissionStatus === "pending").length;
  document.getElementById("admin-stat-passed").textContent = submissions.filter(s => s.grade === "PASS").length;
  document.getElementById("admin-stat-redo").textContent = submissions.filter(s => s.grade === "REDO").length;

  // Render project selection status banner
  const settingBanner = document.getElementById("selection-status-badge");
  if (state.selectionSetting.enabled) {
    settingBanner.textContent = "Project Selection is Enabled";
    settingBanner.style.background = "rgba(16, 185, 129, 0.1)";
    settingBanner.style.borderColor = "var(--success)";
    settingBanner.style.color = "var(--success)";
  } else {
    settingBanner.textContent = "Project Selection is Disabled";
    settingBanner.style.background = "rgba(255, 62, 62, 0.1)";
    settingBanner.style.borderColor = "var(--accent-red)";
    settingBanner.style.color = "var(--accent-red)";
  }

  // Admin live monitor table
  const monitorTable = document.getElementById("admin-live-submission-table");
  monitorTable.innerHTML = "";

  if (groups.length === 0) {
    monitorTable.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-secondary);">No groups initialized yet.</td></tr>`;
    return;
  }

  groups.forEach(g => {
    const leader = students.find(s => s.id === g.leaderId);
    const project = projects.find(p => p.id === g.projectId);
    const sub = submissions.find(s => s.groupId === g.id);

    const leaderText = leader ? leader.fullName : "None Assigned";
    const projectText = project ? project.name : "Waiting Allocation";
    
    let badgeClass = "badge-danger";
    let statusText = "⏳ Pending";

    if (g.submissionStatus === "submitted") {
      badgeClass = "badge-info";
      statusText = "✅ Submitted";
    } else if (g.submissionStatus === "graded") {
      const isPass = sub && sub.grade === "PASS";
      badgeClass = isPass ? "badge-success" : "badge-danger";
      statusText = isPass ? "PASS ✅" : "REDO 🔄";
    }

    const row = document.createElement("tr");
    row.innerHTML = `
      <td><strong>${g.name}</strong></td>
      <td>${leaderText}</td>
      <td>${projectText}</td>
      <td><span class="badge ${badgeClass}">${statusText}</span></td>
      <td><button class="btn btn-secondary" style="padding: 6px 12px; font-size: 0.8rem;">Inspect</button></td>
    `;

    row.querySelector("button").onclick = () => {
      window.router.navigate("admin-groups");
      setTimeout(() => inspectGroup(g.id), 100);
    };

    monitorTable.appendChild(row);
  });
}

// RENDERING: STUDENT DATABASE MANAGEMENT
function renderAdminStudentsTable() {
  const query = document.getElementById("admin-student-search").value.toLowerCase();
  const body = document.getElementById("admin-students-table-body");
  body.innerHTML = "";

  let list = state.students;
  if (query) {
    list = list.filter(s => 
      s.fullName.toLowerCase().includes(query) || 
      s.regNumber.toLowerCase().includes(query)
    );
  }

  if (list.length === 0) {
    body.innerHTML = `<tr><td colspan="5" style="text-align: center; color:var(--text-secondary);">No student records match search filters.</td></tr>`;
    return;
  }

  list.forEach(s => {
    const grp = s.groupId ? `Group ${s.groupId.replace("group_", "")}` : "Not Assigned";
    const leaderBadge = s.isLeader ? `<span class="badge badge-danger">Leader</span>` : `<span class="badge badge-info">Member</span>`;
    
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><strong>${s.fullName}</strong></td>
      <td><code>${s.regNumber}</code></td>
      <td>${grp}</td>
      <td>${leaderBadge}</td>
      <td>
        <button class="btn btn-secondary btn-edit" style="padding: 6px 10px; font-size: 0.75rem;">Edit</button>
        <button class="btn btn-secondary btn-delete" style="padding: 6px 10px; font-size: 0.75rem; background:rgba(255, 62, 62, 0.1); border-color:var(--accent-red); color:var(--accent-red);">Delete</button>
      </td>
    `;

    row.querySelector(".btn-edit").onclick = () => openEditStudentModal(s);
    row.querySelector(".btn-delete").onclick = () => {
      if (confirm(`Are you sure you want to delete ${s.fullName}?`)) {
        showLoading("Removing student...");
        window.adminHelpers.deleteStudent(s.id).then(hideLoading).catch(err => {
          alert(err.message);
          hideLoading();
        });
      }
    };

    body.appendChild(row);
  });
}

document.getElementById("admin-student-search").oninput = renderAdminStudentsTable;

// MODALS CONTROL
function openEditStudentModal(student) {
  document.getElementById("edit-student-id").value = student.id;
  document.getElementById("edit-student-name").value = student.fullName;
  document.getElementById("edit-student-reg").value = student.regNumber;
  document.getElementById("edit-student-group").value = student.groupId || "";
  openModal("modal-edit-student");
}

function openModal(id) {
  document.getElementById(id).classList.add("open");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("open");
}

// BIND EDIT STUDENT SUBMIT
document.getElementById("edit-student-form").onsubmit = (e) => {
  e.preventDefault();
  const id = document.getElementById("edit-student-id").value;
  const name = document.getElementById("edit-student-name").value;
  const grp = document.getElementById("edit-student-group").value;

  showLoading("Updating student record...");
  window.adminHelpers.updateStudent(id, name, grp).then(() => {
    closeModal("modal-edit-student");
    hideLoading();
  }).catch(err => {
    alert(err.message);
    hideLoading();
  });
};

// HANDLER FOR BULK IMPORT / MANUAL ENTRY FORM
function setupStudentManualForm() {
  const addForm = document.getElementById("admin-add-student-form");
  if (addForm) {
    addForm.onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById("manual-student-name").value;
      const reg = document.getElementById("manual-student-reg").value;
      
      showLoading("Adding Student...");
      window.adminHelpers.addStudent(name, reg).then(() => {
        addForm.reset();
        hideLoading();
      }).catch(err => {
        alert(err.message);
        hideLoading();
      });
    };
  }

  // CSV Drag and drop zone binding
  const zone = document.getElementById("csv-dropzone");
  const input = document.getElementById("csv-file-input");
  
  if (zone) {
    zone.onclick = () => input.click();
    zone.ondragover = (e) => { e.preventDefault(); zone.classList.add("dragover"); };
    zone.ondragleave = () => zone.classList.remove("dragover");
    zone.ondrop = (e) => {
      e.preventDefault();
      zone.classList.remove("dragover");
      if (e.dataTransfer.files.length > 0) {
        handleCSVUpload(e.dataTransfer.files[0]);
      }
    };
    input.onchange = () => {
      if (input.files.length > 0) {
        handleCSVUpload(input.files[0]);
      }
    };
  }
}

function handleCSVUpload(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    showLoading("Importing students CSV data...");
    window.adminHelpers.importCSV(e.target.result).then(count => {
      alert(`Imported ${count} student records successfully!`);
      hideLoading();
    }).catch(err => {
      alert("CSV Import Error: " + err.message);
      hideLoading();
    });
  };
  reader.readAsText(file);
}

// RENDERING: GROUP ALLOCATION PANELS
function renderAdminGroups() {
  const listBody = document.getElementById("admin-groups-list-table");
  listBody.innerHTML = "";

  if (state.groups.length === 0) {
    listBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-secondary);">No groups initialized. Generate or add slots above.</td></tr>`;
    return;
  }

  state.groups.forEach(g => {
    const mems = state.students.filter(s => s.groupId === g.id);
    const project = state.projects.find(p => p.id === g.projectId);
    
    const projText = project ? project.name : "None Assigned";
    
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><strong>${g.name}</strong></td>
      <td>${mems.length} / ${g.maxSize}</td>
      <td><code>${g.leaderId || 'None'}</code></td>
      <td>${projText}</td>
      <td><button class="btn btn-secondary btn-inspect" style="padding: 6px 12px; font-size: 0.75rem;">Inspect</button></td>
    `;

    row.querySelector(".btn-inspect").onclick = () => inspectGroup(g.id);
    listBody.appendChild(row);
  });
}

function inspectGroup(groupId) {
  const group = state.groups.find(g => g.id === groupId);
  if (!group) return;

  document.getElementById("group-inspect-placeholder").style.display = "none";
  const content = document.getElementById("group-inspect-content");
  content.style.display = "block";

  document.getElementById("inspect-group-id").value = group.id;
  document.getElementById("inspect-group-name-input").value = group.name;
  document.getElementById("inspect-group-capacity-input").value = group.maxSize;
  
  const project = state.projects.find(p => p.id === group.projectId);
  document.getElementById("inspect-group-project-details").textContent = project ? project.name : "None Assigned";

  const members = state.students.filter(s => s.groupId === groupId);
  const memList = document.getElementById("inspect-members-list");
  memList.innerHTML = "";

  if (members.length === 0) {
    memList.innerHTML = `<div style="text-align: center; font-size:0.9rem; color:var(--text-secondary);">No students assigned to this group yet.</div>`;
    return;
  }

  members.forEach(m => {
    const leaderBtnText = m.isLeader ? "Leader ✅" : "Make Leader";
    const leadBtnDisabled = m.isLeader ? "disabled" : "";
    const activeLeaderClass = m.isLeader ? "style='background-color: var(--success);'" : "";

    memList.innerHTML += `
      <div class="file-item">
        <div>
          <div style="font-weight:600; font-size: 0.95rem;">${m.fullName}</div>
          <div style="font-size:0.75rem; color:var(--text-secondary);"><code>${m.regNumber}</code></div>
        </div>
        <button class="btn btn-secondary" ${leadBtnDisabled} ${activeLeaderClass} onclick="window.adminHelpers.assignGroupLeader('${groupId}', '${m.id}')">
          ${leaderBtnText}
        </button>
      </div>
    `;
  });
}

// BIND GENERATE GROUPS & ADD GROUP FORMS
document.getElementById("admin-group-init-form").onsubmit = (e) => {
  e.preventDefault();
  const count = document.getElementById("admin-group-count").value;
  const size = document.getElementById("admin-group-max-size").value;

  if (confirm(`Are you sure you want to generate ${count} groups? This will clear any existing group metadata.`)) {
    showLoading("Initializing Groups...");
    window.adminHelpers.generateGroups(count, size).then(() => {
      document.getElementById("group-inspect-placeholder").style.display = "block";
      document.getElementById("group-inspect-content").style.display = "none";
      hideLoading();
    }).catch(err => {
      alert(err.message);
      hideLoading();
    });
  }
};

function setupAdminDashboardForms() {
  // Add single group form binding
  const addGroupForm = document.getElementById("admin-group-add-form");
  if (addGroupForm) {
    addGroupForm.onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById("manual-group-name").value;
      const size = document.getElementById("manual-group-capacity").value;

      showLoading("Creating Group...");
      window.adminHelpers.createGroup(name, size).then(() => {
        addGroupForm.reset();
        hideLoading();
      }).catch(err => {
        alert(err.message);
        hideLoading();
      });
    };
  }

  // Announcements Form Binding
  const announceForm = document.getElementById("admin-announcement-form");
  if (announceForm) {
    announceForm.onsubmit = (e) => {
      e.preventDefault();
      const title = document.getElementById("announcement-title").value;
      const message = document.getElementById("announcement-message").value;

      showLoading("Posting Notice...");
      window.adminHelpers.addAnnouncement(title, message).then(() => {
        announceForm.reset();
        hideLoading();
      }).catch(err => {
        alert(err.message);
        hideLoading();
      });
    };
  }
}

// CRUD GROUPS VIA INSPECTOR ACTIONS
async function updateGroupFromInspect() {
  const id = document.getElementById("inspect-group-id").value;
  const name = document.getElementById("inspect-group-name-input").value;
  const size = document.getElementById("inspect-group-capacity-input").value;

  if (!id) return;
  showLoading("Updating Group parameters...");
  try {
    await window.adminHelpers.updateGroup(id, name, size);
    renderAdminGroups();
  } catch (err) {
    alert(err.message);
  } finally {
    hideLoading();
  }
}

async function deleteGroupFromInspect() {
  const id = document.getElementById("inspect-group-id").value;
  if (!id) return;

  if (confirm("Are you sure you want to delete this group? All enrolled members will be unassigned.")) {
    showLoading("Removing Group...");
    try {
      await window.adminHelpers.deleteGroup(id);
      document.getElementById("group-inspect-placeholder").style.display = "block";
      document.getElementById("group-inspect-content").style.display = "none";
      renderAdminGroups();
    } catch (err) {
      alert(err.message);
    } finally {
      hideLoading();
    }
  }
}

// ANNOUNCEMENT DELETE ACTION
async function removeAnnouncementClick(id) {
  if (confirm("Are you sure you want to remove this notice?")) {
    showLoading("Deleting Announcement...");
    try {
      await window.adminHelpers.deleteAnnouncement(id);
    } catch (err) {
      alert(err.message);
    } finally {
      hideLoading();
    }
  }
}

// RENDERING: PROJECTS CONFIG PANEL
function renderAdminProjects() {
  const list = document.getElementById("admin-projects-list");
  list.innerHTML = "";

  if (state.projects.length === 0) {
    list.innerHTML = `<div style="text-align: center; color:var(--text-secondary); padding: 40px 0;">No projects added yet. Use form on the left.</div>`;
    return;
  }

  state.projects.forEach(p => {
    const assignedText = p.isAssigned ? `<span class="badge badge-success">Assigned</span>` : `<span class="badge badge-warning">Available</span>`;
    
    const card = document.createElement("div");
    card.className = "material-card";
    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
        <h4 style="font-weight: 700;">${p.name}</h4>
        ${assignedText}
      </div>
      <p style="font-size: 0.85rem; color:var(--text-secondary); margin-bottom: 12px;">${p.description}</p>
      <div style="display: flex; gap: 8px;">
        <button class="btn btn-secondary btn-edit" style="padding: 6px 12px; font-size: 0.75rem;">Edit</button>
        <button class="btn btn-secondary btn-delete" style="padding: 6px 12px; font-size: 0.75rem; background:rgba(255, 62, 62, 0.1); border-color:var(--accent-red); color:var(--accent-red);">Delete</button>
      </div>
    `;

    card.querySelector(".btn-edit").onclick = () => loadProjectIntoForm(p);
    card.querySelector(".btn-delete").onclick = () => {
      if (confirm(`Are you sure you want to delete project ${p.name}?`)) {
        showLoading("Deleting project...");
        window.adminHelpers.deleteProject(p.id).then(hideLoading).catch(err => {
          alert(err.message);
          hideLoading();
        });
      }
    };

    list.appendChild(card);
  });
}

function loadProjectIntoForm(p) {
  document.getElementById("admin-project-form-title").textContent = "Modify Project Library";
  document.getElementById("admin-project-id").value = p.id;
  document.getElementById("project-form-name").value = p.name;
  document.getElementById("project-form-difficulty").value = p.difficulty;
  document.getElementById("project-form-components").value = p.components.join(", ");
  document.getElementById("project-form-desc").value = p.description;
  document.getElementById("project-form-objectives").value = p.objectives.join("\n");
  document.getElementById("project-form-deliverables").value = p.deliverables.join(", ");
  document.getElementById("project-form-resources").value = p.resources.join(", ");
  
  document.getElementById("btn-project-cancel").style.display = "inline-flex";
}

function resetProjectForm() {
  document.getElementById("admin-project-form-title").textContent = "Create New Project";
  document.getElementById("admin-project-form").reset();
  document.getElementById("admin-project-id").value = "";
  document.getElementById("btn-project-cancel").style.display = "none";
}

// BIND PROJECT FORM SUBMIT
document.getElementById("admin-project-form").onsubmit = (e) => {
  e.preventDefault();
  
  const id = document.getElementById("admin-project-id").value;
  const name = document.getElementById("project-form-name").value;
  const difficulty = document.getElementById("project-form-difficulty").value;
  const components = document.getElementById("project-form-components").value;
  const description = document.getElementById("project-form-desc").value;
  const objectives = document.getElementById("project-form-objectives").value;
  const deliverables = document.getElementById("project-form-deliverables").value;
  const resources = document.getElementById("project-form-resources").value;

  const projectData = {
    id,
    name,
    difficulty,
    components,
    description,
    objectives,
    deliverables,
    resources
  };

  showLoading("Saving Project library record...");
  window.adminHelpers.saveProject(projectData).then(() => {
    resetProjectForm();
    hideLoading();
  }).catch(err => {
    alert(err.message);
    hideLoading();
  });
};

// RENDERING: SUBMISSIONS & GRADING PANEL
function renderAdminGrading() {
  const tableBody = document.getElementById("admin-grading-list-table");
  tableBody.innerHTML = "";

  if (state.submissions.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color:var(--text-secondary);">No submissions received yet.</td></tr>`;
    return;
  }

  state.submissions.forEach(sub => {
    const group = state.groups.find(g => g.id === sub.groupId);
    const groupName = group ? group.name : sub.groupId;
    
    const project = state.projects.find(p => p.id === group.projectId);
    const projectName = project ? project.name : "Unknown Project";
    
    const timeStr = new Date(sub.submittedAt).toLocaleTimeString();
    const gradeBadge = sub.grade ? `<span class="badge ${sub.grade === 'PASS' ? 'badge-success' : 'badge-danger'}">${sub.grade}</span>` : `<span class="badge badge-warning">Grading Pending</span>`;

    const row = document.createElement("tr");
    row.innerHTML = `
      <td><strong>${groupName}</strong></td>
      <td>${projectName}</td>
      <td><code>${timeStr}</code></td>
      <td>${gradeBadge}</td>
      <td><button class="btn btn-secondary btn-grade" style="padding: 6px 12px; font-size: 0.75rem;">Grade</button></td>
    `;

    row.querySelector(".btn-grade").onclick = () => loadSubmissionIntoReviewer(sub);
    tableBody.appendChild(row);
  });
}

function loadSubmissionIntoReviewer(sub) {
  document.getElementById("grading-inspect-placeholder").style.display = "none";
  const content = document.getElementById("grading-inspect-content");
  content.style.display = "block";

  const group = state.groups.find(g => g.id === sub.groupId);
  document.getElementById("grade-inspect-group-name").textContent = group ? group.name : sub.groupId;
  
  const project = state.projects.find(p => p.id === group.projectId);
  document.getElementById("grade-inspect-project-name").textContent = project ? project.name : "Unassigned";

  // Build files listing
  const fileContainer = document.getElementById("grade-inspect-files");
  fileContainer.innerHTML = sub.files.map(f => `
    <div class="file-item">
      <span class="file-item-name">${f.name}</span>
      <a href="${f.url}" target="_blank" class="btn btn-secondary" style="padding: 4px 10px; font-size:0.75rem;">Download</a>
    </div>
  `).join("");

  const videoAnchor = document.getElementById("grade-inspect-video");
  if (sub.videoLink) {
    videoAnchor.href = sub.videoLink;
    videoAnchor.textContent = sub.videoLink;
    videoAnchor.style.display = "inline-block";
  } else {
    videoAnchor.textContent = "No video link submitted.";
    videoAnchor.removeAttribute("href");
  }

  document.getElementById("grade-form-submission-id").value = sub.groupId;
  document.getElementById("grade-form-feedback").value = sub.feedback || "";
}

// BIND SUBMIT ASSESSMENT BUTTONS
function submitGrade(status) {
  const groupId = document.getElementById("grade-form-submission-id").value;
  const feedback = document.getElementById("grade-form-feedback").value;

  if (!feedback.trim()) {
    alert("Please enter evaluator comments before submitting a grade.");
    return;
  }

  showLoading("Submitting Grade...");
  window.adminHelpers.gradeSubmission(groupId, status, feedback).then(() => {
    document.getElementById("grading-inspect-placeholder").style.display = "block";
    document.getElementById("grading-inspect-content").style.display = "none";
    hideLoading();
  }).catch(err => {
    alert(err.message);
    hideLoading();
  });
}

// EXPOSE ADMIN BUTTON CLICKS
document.getElementById("btn-enable-selection").onclick = () => {
  showLoading("Toggling Project Selection...");
  window.adminHelpers.toggleProjectSelection(true).then(hideLoading);
};

document.getElementById("btn-disable-selection").onclick = () => {
  showLoading("Toggling Project Selection...");
  window.adminHelpers.toggleProjectSelection(false).then(hideLoading);
};

// TIMER CONTROLLER BTNS BINDINGS
document.getElementById("btn-timer-start").onclick = () => {
  const duration = document.getElementById("admin-timer-duration").value;
  showLoading("Configuring Competition Timer...");
  window.adminHelpers.controlTimer("start", duration).then(hideLoading);
};

document.getElementById("btn-timer-pause").onclick = () => {
  showLoading("Pausing Timer...");
  window.adminHelpers.controlTimer("pause").then(hideLoading);
};

document.getElementById("btn-timer-resume").onclick = () => {
  showLoading("Resuming Timer...");
  window.adminHelpers.controlTimer("resume").then(hideLoading);
};

document.getElementById("btn-timer-stop").onclick = () => {
  const duration = document.getElementById("admin-timer-duration").value;
  showLoading("Stopping Competition Timer...");
  window.adminHelpers.controlTimer("stop", duration).then(hideLoading);
};

// BULK EXPORT SAMPLE DUMMY BLOB
function downloadSampleCSV() {
  const csvContent = "data:text/csv;charset=utf-8,Full Name,Registration Number\nJane Doe,2023/EDU/001\nJohn Smith,2023/EDU/002\nAlice Johnson,2023/EDU/003";
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", "sample_roster.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// DOWNLOAD DUMMY FILE HELPER
function downloadDummy(filename, text) {
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// LIGHTBOX UTILS
function openLightbox(src, alt) {
  const modal = document.getElementById("lightbox-modal");
  const img = document.getElementById("lightbox-img");
  const caption = document.getElementById("lightbox-caption");
  if (modal && img) {
    img.src = src;
    caption.textContent = alt || "";
    openModal("lightbox-modal");
  }
}

// EXPOSE UTILS GLOBAL
window.appHelpers = {
  toggleLoginRole,
  closeModal,
  removeUploadFile,
  downloadSampleCSV,
  downloadDummy,
  openLightbox
};

window.adminHelpers = {
  ...window.adminHelpers,
  submitGrade,
  resetProjectForm,
  updateGroupFromInspect,
  deleteGroupFromInspect,
  removeAnnouncementClick
};
