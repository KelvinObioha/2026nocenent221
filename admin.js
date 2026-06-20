// Admin Operations & Management Logic Module
import { drawWheel } from "./wheel.js";

// Check if Firebase is available and configured, otherwise default to local mock storage
const isMock = () => !window.firebaseConfigured;

// AUDIT LOGGING HELPER
export async function writeAuditLog(action, details, user = "system") {
  const timestamp = Date.now();
  const log = {
    id: "log_" + timestamp + "_" + Math.floor(Math.random() * 1000),
    action,
    details,
    user,
    timestamp
  };

  if (isMock()) {
    let mockLogs = JSON.parse(localStorage.getItem("mock_audit_logs") || "[]");
    mockLogs.unshift(log);
    localStorage.setItem("mock_audit_logs", JSON.stringify(mockLogs));
    triggerMockUpdate("auditLogs");
    return;
  }

  try {
    const { doc, setDoc } = window.dbHelpers;
    await setDoc(doc(window.db, "auditLogs", log.id), log);
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}

// MANUAL Student Entry
export async function addStudent(name, regNumber) {
  const student = {
    id: regNumber.trim(),
    fullName: name.trim(),
    regNumber: regNumber.trim(),
    groupId: "",
    isLeader: false
  };

  if (isMock()) {
    let mockStudents = JSON.parse(localStorage.getItem("mock_students") || "[]");
    if (mockStudents.some(s => s.regNumber === student.regNumber)) {
      throw new Error("Registration number already exists.");
    }
    mockStudents.push(student);
    localStorage.setItem("mock_students", JSON.stringify(mockStudents));
    await writeAuditLog("student_registered", `Manually registered student: ${name} (${regNumber})`, "admin@nocen.ent221");
    triggerMockUpdate("students");
    return;
  }

  // Firebase integration
  const { doc, setDoc, getDoc } = window.dbHelpers;
  const studentRef = doc(window.db, "students", student.id);
  const snap = await getDoc(studentRef);
  if (snap.exists()) {
    throw new Error("Registration number already exists in Firestore.");
  }
  await setDoc(studentRef, student);
  await writeAuditLog("student_registered", `Manually registered student: ${name} (${regNumber})`, "admin@nocen.ent221");
}

// BULK CSV Roster Import
export async function importCSV(csvText) {
  const lines = csvText.split(/\r?\n/);
  if (lines.length < 2) throw new Error("CSV file is empty or invalid.");
  
  // Header parsing
  const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
  const nameIndex = headers.indexOf("full name");
  const regIndex = headers.indexOf("registration number");
  
  if (nameIndex === -1 || regIndex === -1) {
    throw new Error("CSV must contain 'Full Name' and 'Registration Number' columns.");
  }
  
  const parsedStudents = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    // Quick comma parsing (supports quotes briefly)
    const columns = line.split(",").map(c => c.trim().replace(/^["']|["']$/g, ""));
    if (columns.length < Math.max(nameIndex, regIndex) + 1) continue;
    
    const name = columns[nameIndex];
    const reg = columns[regIndex];
    
    if (name && reg) {
      parsedStudents.push({
        id: reg,
        fullName: name,
        regNumber: reg,
        groupId: "",
        isLeader: false
      });
    }
  }

  if (parsedStudents.length === 0) throw new Error("No valid student records found in CSV.");

  if (isMock()) {
    let mockStudents = JSON.parse(localStorage.getItem("mock_students") || "[]");
    let count = 0;
    parsedStudents.forEach(newStudent => {
      if (!mockStudents.some(s => s.regNumber === newStudent.regNumber)) {
        mockStudents.push(newStudent);
        count++;
      }
    });
    localStorage.setItem("mock_students", JSON.stringify(mockStudents));
    await writeAuditLog("csv_import", `Bulk imported ${count} students via CSV`, "admin@nocen.ent221");
    triggerMockUpdate("students");
    return count;
  }

  // Firebase batch write
  const { doc, writeBatch } = window.dbHelpers;
  const batch = writeBatch(window.db);
  parsedStudents.forEach(student => {
    const ref = doc(window.db, "students", student.id);
    batch.set(ref, student);
  });
  await batch.commit();
  await writeAuditLog("csv_import", `Bulk imported ${parsedStudents.length} students via CSV`, "admin@nocen.ent221");
  return parsedStudents.length;
}

// DELETE STUDENT
export async function deleteStudent(studentId) {
  if (isMock()) {
    let mockStudents = JSON.parse(localStorage.getItem("mock_students") || "[]");
    mockStudents = mockStudents.filter(s => s.id !== studentId);
    localStorage.setItem("mock_students", JSON.stringify(mockStudents));
    await writeAuditLog("student_deleted", `Deleted student: ${studentId}`, "admin@nocen.ent221");
    triggerMockUpdate("students");
    return;
  }

  const { doc, deleteDoc } = window.dbHelpers;
  await deleteDoc(doc(window.db, "students", studentId));
  await writeAuditLog("student_deleted", `Deleted student: ${studentId}`, "admin@nocen.ent221");
}

// UPDATE STUDENT (Edit Name/Group)
export async function updateStudent(studentId, name, groupId) {
  if (isMock()) {
    let mockStudents = JSON.parse(localStorage.getItem("mock_students") || "[]");
    const idx = mockStudents.findIndex(s => s.id === studentId);
    if (idx !== -1) {
      mockStudents[idx].fullName = name;
      mockStudents[idx].groupId = groupId;
      localStorage.setItem("mock_students", JSON.stringify(mockStudents));
      await writeAuditLog("student_updated", `Updated student ${studentId}: Name = ${name}, Group = ${groupId}`, "admin@nocen.ent221");
      triggerMockUpdate("students");
    }
    return;
  }

  const { doc, updateDoc } = window.dbHelpers;
  await updateDoc(doc(window.db, "students", studentId), {
    fullName: name,
    groupId: groupId
  });
  await writeAuditLog("student_updated", `Updated student ${studentId}: Name = ${name}, Group = ${groupId}`, "admin@nocen.ent221");
}

// INITIALIZE GROUPS (Bulk)
export async function generateGroups(count, maxSize) {
  const groups = [];
  for (let i = 1; i <= count; i++) {
    groups.push({
      id: `group_${i}`,
      name: `Group ${i}`,
      maxSize: parseInt(maxSize),
      leaderId: "",
      projectId: "",
      submissionStatus: "pending",
      submissionId: ""
    });
  }

  if (isMock()) {
    localStorage.setItem("mock_groups", JSON.stringify(groups));
    localStorage.removeItem("mock_submissions");
    await writeAuditLog("groups_initialized", `Regenerated group infrastructure (groups count: ${count}, capacity: ${maxSize})`, "admin@nocen.ent221");
    triggerMockUpdate("groups");
    triggerMockUpdate("submissions");
    return;
  }

  const { doc, writeBatch } = window.dbHelpers;
  const batch = writeBatch(window.db);
  groups.forEach(g => {
    batch.set(doc(window.db, "groups", g.id), g);
  });
  await batch.commit();
  await writeAuditLog("groups_initialized", `Regenerated group infrastructure (groups count: ${count}, capacity: ${maxSize})`, "admin@nocen.ent221");
}

// CREATE SINGLE GROUP MANUALLY
export async function createGroup(name, maxSize) {
  const gId = "group_" + Date.now();
  const group = {
    id: gId,
    name: name.trim(),
    maxSize: parseInt(maxSize),
    leaderId: "",
    projectId: "",
    submissionStatus: "pending",
    submissionId: ""
  };

  if (isMock()) {
    let mockGroups = JSON.parse(localStorage.getItem("mock_groups") || "[]");
    if (mockGroups.some(g => g.name.toLowerCase() === group.name.toLowerCase())) {
      throw new Error("Group name already exists.");
    }
    mockGroups.push(group);
    localStorage.setItem("mock_groups", JSON.stringify(mockGroups));
    await writeAuditLog("group_created", `Created group manually: ${group.name}`, "admin@nocen.ent221");
    triggerMockUpdate("groups");
    return;
  }

  const { doc, setDoc } = window.dbHelpers;
  await setDoc(doc(window.db, "groups", gId), group);
  await writeAuditLog("group_created", `Created group manually: ${group.name}`, "admin@nocen.ent221");
}

// UPDATE GROUP FROM INSPECTOR
export async function updateGroup(groupId, name, maxSize) {
  if (isMock()) {
    let mockGroups = JSON.parse(localStorage.getItem("mock_groups") || "[]");
    const idx = mockGroups.findIndex(g => g.id === groupId);
    if (idx !== -1) {
      const oldName = mockGroups[idx].name;
      mockGroups[idx].name = name;
      mockGroups[idx].maxSize = parseInt(maxSize);
      localStorage.setItem("mock_groups", JSON.stringify(mockGroups));
      await writeAuditLog("group_updated", `Updated group: ${oldName} -> ${name} (size: ${maxSize})`, "admin@nocen.ent221");
      triggerMockUpdate("groups");
    }
    return;
  }

  const { doc, updateDoc } = window.dbHelpers;
  await updateDoc(doc(window.db, "groups", groupId), {
    name: name,
    maxSize: parseInt(maxSize)
  });
  await writeAuditLog("group_updated", `Updated group: ${groupId} to ${name} (size: ${maxSize})`, "admin@nocen.ent221");
}

// DELETE GROUP
export async function deleteGroup(groupId) {
  if (isMock()) {
    let mockGroups = JSON.parse(localStorage.getItem("mock_groups") || "[]");
    let mockStudents = JSON.parse(localStorage.getItem("mock_students") || "[]");
    const groupName = mockGroups.find(g => g.id === groupId)?.name || groupId;

    mockGroups = mockGroups.filter(g => g.id !== groupId);
    // Unassign students from this group
    mockStudents = mockStudents.map(s => {
      if (s.groupId === groupId) {
        s.groupId = "";
        s.isLeader = false;
      }
      return s;
    });

    localStorage.setItem("mock_groups", JSON.stringify(mockGroups));
    localStorage.setItem("mock_students", JSON.stringify(mockStudents));
    await writeAuditLog("group_deleted", `Deleted group: ${groupName}`, "admin@nocen.ent221");
    triggerMockUpdate("groups");
    triggerMockUpdate("students");
    return;
  }

  const { doc, deleteDoc, collection, getDocs, query, where, writeBatch } = window.dbHelpers;
  const batch = writeBatch(window.db);
  
  // Unassign students in DB
  const q = query(collection(window.db, "students"), where("groupId", "==", groupId));
  const snap = await getDocs(q);
  snap.forEach(sDoc => {
    batch.update(sDoc.ref, { groupId: "", isLeader: false });
  });

  // Delete the group document
  batch.delete(doc(window.db, "groups", groupId));
  await batch.commit();
  await writeAuditLog("group_deleted", `Deleted group ID: ${groupId}`, "admin@nocen.ent221");
}

// MAKE LEADER
export async function assignGroupLeader(groupId, studentId) {
  if (isMock()) {
    let mockGroups = JSON.parse(localStorage.getItem("mock_groups") || "[]");
    let mockStudents = JSON.parse(localStorage.getItem("mock_students") || "[]");
    
    // Clear leaders of this group
    mockStudents = mockStudents.map(s => {
      if (s.groupId === groupId) s.isLeader = (s.id === studentId);
      return s;
    });
    
    mockGroups = mockGroups.map(g => {
      if (g.id === groupId) g.leaderId = studentId;
      return g;
    });

    localStorage.setItem("mock_groups", JSON.stringify(mockGroups));
    localStorage.setItem("mock_students", JSON.stringify(mockStudents));
    await writeAuditLog("leader_assigned", `Assigned student ID ${studentId} as leader of group ${groupId}`, "admin@nocen.ent221");
    triggerMockUpdate("groups");
    triggerMockUpdate("students");
    return;
  }

  const { doc, runTransaction } = window.dbHelpers;
  await runTransaction(window.db, async (transaction) => {
    const groupRef = doc(window.db, "groups", groupId);
    const queryStudents = window.dbHelpers.query(
      window.dbHelpers.collection(window.db, "students"), 
      window.dbHelpers.where("groupId", "==", groupId)
    );
    const studentsSnap = await window.dbHelpers.getDocs(queryStudents);

    // Update group leader field
    transaction.update(groupRef, { leaderId: studentId });

    // Update all group members isLeader tag
    studentsSnap.forEach(sDoc => {
      const isLead = sDoc.id === studentId;
      transaction.update(sDoc.ref, { isLeader: isLead });
    });
  });
  await writeAuditLog("leader_assigned", `Assigned student ID ${studentId} as leader of group ${groupId}`, "admin@nocen.ent221");
}

// SAVE/CREATE PROJECT
export async function saveProject(projectData) {
  const isNew = !projectData.id;
  const pId = isNew ? "project_" + Date.now() : projectData.id;
  
  const project = {
    id: pId,
    name: projectData.name,
    description: projectData.description,
    difficulty: projectData.difficulty,
    objectives: projectData.objectives.split("\n").map(o => o.trim()).filter(Boolean),
    components: projectData.components.split(",").map(c => c.trim()).filter(Boolean),
    deliverables: projectData.deliverables.split(",").map(d => d.trim()).filter(Boolean),
    resources: projectData.resources.split(",").map(r => r.trim()).filter(Boolean),
    isAssigned: projectData.isAssigned || false
  };

  if (isMock()) {
    let mockProjects = JSON.parse(localStorage.getItem("mock_projects") || "[]");
    if (isNew) {
      mockProjects.push(project);
    } else {
      const idx = mockProjects.findIndex(p => p.id === pId);
      if (idx !== -1) mockProjects[idx] = project;
    }
    localStorage.setItem("mock_projects", JSON.stringify(mockProjects));
    await writeAuditLog("project_saved", `${isNew ? 'Created' : 'Updated'} project specs: ${project.name}`, "admin@nocen.ent221");
    triggerMockUpdate("projects");
    return;
  }

  const { doc, setDoc } = window.dbHelpers;
  await setDoc(doc(window.db, "projects", pId), project);
  await writeAuditLog("project_saved", `${isNew ? 'Created' : 'Updated'} project specs: ${project.name}`, "admin@nocen.ent221");
}

// DELETE PROJECT
export async function deleteProject(projectId) {
  if (isMock()) {
    let mockProjects = JSON.parse(localStorage.getItem("mock_projects") || "[]");
    mockProjects = mockProjects.filter(p => p.id !== projectId);
    localStorage.setItem("mock_projects", JSON.stringify(mockProjects));
    await writeAuditLog("project_deleted", `Deleted project ID: ${projectId}`, "admin@nocen.ent221");
    triggerMockUpdate("projects");
    return;
  }

  const { doc, deleteDoc } = window.dbHelpers;
  await deleteDoc(doc(window.db, "projects", projectId));
  await writeAuditLog("project_deleted", `Deleted project ID: ${projectId}`, "admin@nocen.ent221");
}

// ENABLE/DISABLE PROJECT SELECTION
export async function toggleProjectSelection(enabled) {
  if (isMock()) {
    localStorage.setItem("mock_selection_enabled", enabled ? "true" : "false");
    await writeAuditLog("selection_toggled", `Project selection allowed wheel setting changed to: ${enabled}`, "admin@nocen.ent221");
    triggerMockUpdate("settings");
    return;
  }

  const { doc, setDoc } = window.dbHelpers;
  await setDoc(doc(window.db, "settings", "project_selection"), { enabled });
  await writeAuditLog("selection_toggled", `Project selection allowed wheel setting changed to: ${enabled}`, "admin@nocen.ent221");
}

// COMPETITION TIMER CONTROL PANEL
export async function controlTimer(action, durationMinutes = 40) {
  const now = Date.now();
  let timerState = {
    id: "timer_state",
    duration: parseInt(durationMinutes),
    startTime: null,
    endTime: null,
    remainingSeconds: parseInt(durationMinutes) * 60,
    status: "idle"
  };

  if (isMock()) {
    const current = JSON.parse(localStorage.getItem("mock_timer") || "null");
    if (current) timerState = current;
  } else {
    const { doc, getDoc } = window.dbHelpers;
    const snap = await getDoc(doc(window.db, "competitionTimer", "timer_state"));
    if (snap.exists()) timerState = snap.data();
  }

  timerState.duration = parseInt(durationMinutes);

  switch (action) {
    case "start":
      timerState.status = "running";
      timerState.startTime = now;
      timerState.endTime = now + (timerState.remainingSeconds * 1000);
      break;
    case "pause":
      if (timerState.status === "running") {
        timerState.status = "paused";
        timerState.remainingSeconds = Math.max(0, Math.round((timerState.endTime - now) / 1000));
        timerState.startTime = null;
        timerState.endTime = null;
      }
      break;
    case "resume":
      if (timerState.status === "paused") {
        timerState.status = "running";
        timerState.startTime = now;
        timerState.endTime = now + (timerState.remainingSeconds * 1000);
      }
      break;
    case "stop":
      timerState.status = "stopped";
      timerState.startTime = null;
      timerState.endTime = null;
      timerState.remainingSeconds = parseInt(durationMinutes) * 60;
      break;
  }

  if (isMock()) {
    localStorage.setItem("mock_timer", JSON.stringify(timerState));
    await writeAuditLog("timer_action", `Timer state configured to: ${action} (duration: ${durationMinutes} mins)`, "admin@nocen.ent221");
    triggerMockUpdate("timer");
  } else {
    const { doc, setDoc } = window.dbHelpers;
    await setDoc(doc(window.db, "competitionTimer", "timer_state"), timerState);
    await writeAuditLog("timer_action", `Timer state configured to: ${action} (duration: ${durationMinutes} mins)`, "admin@nocen.ent221");
  }
}

// REVIEW & GRADING
export async function gradeSubmission(groupId, grade, feedback) {
  const now = Date.now();

  if (isMock()) {
    let mockSubmissions = JSON.parse(localStorage.getItem("mock_submissions") || "[]");
    let mockGroups = JSON.parse(localStorage.getItem("mock_groups") || "[]");
    
    const sIdx = mockSubmissions.findIndex(s => s.groupId === groupId);
    if (sIdx !== -1) {
      mockSubmissions[sIdx].grade = grade;
      mockSubmissions[sIdx].feedback = feedback;
      mockSubmissions[sIdx].gradedAt = now;
    }
    
    const gIdx = mockGroups.findIndex(g => g.id === groupId);
    if (gIdx !== -1) {
      mockGroups[gIdx].submissionStatus = "graded";
    }

    localStorage.setItem("mock_submissions", JSON.stringify(mockSubmissions));
    localStorage.setItem("mock_groups", JSON.stringify(mockGroups));
    await writeAuditLog("submission_graded", `Graded submission for group ${groupId} with status: ${grade}`, "admin@nocen.ent221");
    triggerMockUpdate("submissions");
    triggerMockUpdate("groups");
    return;
  }

  const { doc, writeBatch } = window.dbHelpers;
  const batch = writeBatch(window.db);
  
  batch.update(doc(window.db, "submissions", groupId), {
    grade,
    feedback,
    gradedAt: now
  });

  batch.update(doc(window.db, "groups", groupId), {
    submissionStatus: "graded"
  });

  await batch.commit();
  await writeAuditLog("submission_graded", `Graded submission for group ${groupId} with status: ${grade}`, "admin@nocen.ent221");
}

// ANNOUNCEMENTS POST/DELETE
export async function addAnnouncement(title, message) {
  const id = "announcement_" + Date.now();
  const announcement = {
    id,
    title: title.trim(),
    message: message.trim(),
    timestamp: Date.now()
  };

  if (isMock()) {
    let mockAnnouncements = JSON.parse(localStorage.getItem("mock_announcements") || "[]");
    mockAnnouncements.unshift(announcement);
    localStorage.setItem("mock_announcements", JSON.stringify(mockAnnouncements));
    await writeAuditLog("announcement_posted", `Announcement posted: ${title}`, "admin@nocen.ent221");
    triggerMockUpdate("announcements");
    return;
  }

  const { doc, setDoc } = window.dbHelpers;
  await setDoc(doc(window.db, "announcements", id), announcement);
  await writeAuditLog("announcement_posted", `Announcement posted: ${title}`, "admin@nocen.ent221");
}

export async function deleteAnnouncement(id) {
  if (isMock()) {
    let mockAnnouncements = JSON.parse(localStorage.getItem("mock_announcements") || "[]");
    const title = mockAnnouncements.find(a => a.id === id)?.title || id;
    mockAnnouncements = mockAnnouncements.filter(a => a.id !== id);
    localStorage.setItem("mock_announcements", JSON.stringify(mockAnnouncements));
    await writeAuditLog("announcement_deleted", `Deleted announcement: ${title}`, "admin@nocen.ent221");
    triggerMockUpdate("announcements");
    return;
  }

  const { doc, deleteDoc } = window.dbHelpers;
  await deleteDoc(doc(window.db, "announcements", id));
  await writeAuditLog("announcement_deleted", `Deleted announcement ID: ${id}`, "admin@nocen.ent221");
}

// Local mock trigger function to notify app logic when data shifts
function triggerMockUpdate(key) {
  const event = new CustomEvent("mock_update", { detail: { key } });
  window.dispatchEvent(event);
}

// Delete all student records (Roster clear)
async function deleteAllStudents() {
  if (isMock()) {
    localStorage.setItem("mock_students", "[]");
    await writeAuditLog("roster_cleared", `Cleared entire student registry database`, "admin@nocen.ent221");
    triggerMockUpdate("students");
    return;
  }

  const { getDocs, collection, doc, deleteDoc, writeBatch } = window.dbHelpers;
  const snap = await getDocs(collection(window.db, "students"));
  const batch = writeBatch(window.db);
  snap.forEach(sDoc => {
    batch.delete(sDoc.ref);
  });
  await batch.commit();
  await writeAuditLog("roster_cleared", `Cleared entire student registry database`, "admin@nocen.ent221");
}

// Seed Mock Data helper
export function seedMockData() {
  if (!localStorage.getItem("mock_projects")) {
    const sampleProjects = [
      {
        id: "proj_1",
        name: "Smart Attendance System",
        description: "Automated classroom check-in system using an ESP32 Cam module and RFID identification boards.",
        difficulty: "Medium",
        objectives: ["Setup RFID hardware", "Connect ESP32 to local network", "Log attendance data to Firestore"],
        components: ["ESP32 Camera module", "RC522 RFID board", "Buzzer", "Jumpers"],
        deliverables: ["Wiring blueprint", "GitHub firmware codebase", "Short live demo video"],
        resources: ["https://docs.arduino.cc/hardware/esp32", "https://randomnerdtutorials.com"],
        isAssigned: false
      },
      {
        id: "proj_2",
        name: "Smart Irrigation System",
        description: "Detect agricultural moisture constraints dynamically and regulate water pumps autonomously.",
        difficulty: "Easy",
        objectives: ["Calibrate soil moisture sensors", "Interface water relay systems", "Monitor water consumption"],
        components: ["Arduino Uno", "Moisture probe", "5V relay switch", "Submersible water pump"],
        deliverables: ["Calibration dataset spreadsheet", "Schematic drawings", "Working demonstration"],
        resources: ["https://learn.adafruit.com"],
        isAssigned: false
      },
      {
        id: "proj_3",
        name: "Autonomous Smart Dustbin",
        description: "Optimize waste management with ultrasonic range sensing to toggle garbage lids seamlessly.",
        difficulty: "Easy",
        objectives: ["Calibrate distance range thresholds", "Interface MG996R servo motor", "Calculate lid movement parameters"],
        components: ["Arduino Nano", "HC-SR04 sensor", "MG996R Servo motor", "Battery holder"],
        deliverables: ["Assembled product images", "Codebase repo", "Video pitch"],
        resources: ["https://circuitdigest.com"],
        isAssigned: false
      },
      {
        id: "proj_4",
        name: "Line Following Robotics Car",
        description: "Construct a differential drive robotics vehicle that tracks visual track paths at high speeds.",
        difficulty: "Hard",
        objectives: ["Mount IR sensors array", "Tuned motor PID loop", "Execute 90-degree cornering routines"],
        components: ["L298N Motor driver", "IR sensor array (5 channels)", "Geared DC Motors", "Chassis"],
        deliverables: ["Tuning firmware file", "3-minute speed race video", "Chassis assembly schematic"],
        resources: ["https://maker.pro"],
        isAssigned: false
      }
    ];
    localStorage.setItem("mock_projects", JSON.stringify(sampleProjects));
  }

  // Seed default admin
  if (!localStorage.getItem("mock_admins")) {
    const defaultAdmins = [
      {
        regNumber: "admin@nocen.ent221",
        fullName: "Default Coordinator"
      }
    ];
    localStorage.setItem("mock_admins", JSON.stringify(defaultAdmins));
  }
}

// Auto seed on import
seedMockData();

window.adminHelpers = {
  addStudent,
  importCSV,
  deleteStudent,
  updateStudent,
  generateGroups,
  createGroup,
  updateGroup,
  deleteGroup,
  assignGroupLeader,
  saveProject,
  deleteProject,
  toggleProjectSelection,
  controlTimer,
  gradeSubmission,
  addAnnouncement,
  deleteAnnouncement,
  deleteAllStudents,
  writeAuditLog
};

console.log("Admin operations utility loaded.");
