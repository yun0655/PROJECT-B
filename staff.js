import { auth, app } from "./firebase-auth.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, collection, query, where, orderBy, limit,
  setDoc, deleteDoc, updateDoc, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const db = getFirestore(app);
const accessMessage = document.getElementById("accessMessage");
const roleMessage = document.getElementById("roleMessage");
const bootstrapGuide = document.getElementById("bootstrapGuide");
const adminPanel = document.getElementById("adminPanel");
const queuePanel = document.getElementById("queuePanel");
const staffCases = document.getElementById("staffCases");
const queueMessage = document.getElementById("queueMessage");
const adminDepartments = ["總務處", "學務處", "教務處", "環安中心", "圖書館", "電算中心", "其他／不確定"];
const statuses = ["待處室受理", "處理中", "等待學校回覆", "待廠商施工", "複查中", "已處理", "已結案"];
let currentUser = null;
let currentRole = "";
let currentDepartments = [];
let profiles = [];
let staffByUid = new Map();

async function loadProfiles() {
  const message = document.getElementById("adminMessage");
  message.textContent = "正在載入已登入帳號…";
  try {
    const [profileSnapshot, staffSnapshot] = await Promise.all([
      getDocs(query(collection(db, "profiles"), orderBy("email"), limit(500))),
      getDocs(collection(db, "staffAccess"))
    ]);
    profiles = profileSnapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    staffByUid = new Map(staffSnapshot.docs.map(item => [item.id, item.data()]));
    renderProfileChoices();
    message.textContent = `${profiles.length} 個已登入帳號；管理者只能授權已登入過的帳號。`;
  } catch (error) {
    message.textContent = error.message || "帳號清單載入失敗。請確認管理者權限。";
  }
}

function renderProfileChoices() {
  const select = document.getElementById("staffUsers");
  const filter = document.getElementById("profileSearch").value.trim().toLocaleLowerCase();
  const selected = select.value;
  const visible = profiles.filter(profile => `${profile.email || ""} ${profile.displayName || ""}`.toLocaleLowerCase().includes(filter));
  select.replaceChildren();
  for (const profile of visible) {
    const option = document.createElement("option");
    option.value = profile.id;
    option.dataset.email = profile.email || "";
    const access = staffByUid.get(profile.id);
    const accessText = access?.role === "admin" ? "（系統管理者）" : access?.role === "staff" ? `（${(access.departments || []).join("、")}）` : "（未授權）";
    option.textContent = `${profile.displayName || "未提供姓名"}・${profile.email || "無 Email"}${accessText}`;
    if (profile.id === selected) option.selected = true;
    select.append(option);
  }
}

async function loadCases() {
  queueMessage.textContent = "正在載入授權處室案件…";
  staffCases.replaceChildren();
  try {
    let result;
    if (currentRole === "admin") {
      result = await getDocs(query(collection(db, "cases"), orderBy("createdAt", "desc"), limit(100)));
    } else if (currentRole === "staff" && currentDepartments.length) {
      const snapshots = await Promise.all(currentDepartments.map(department =>
        getDocs(query(collection(db, "cases"), where("department", "==", department), limit(100)))
      ));
      const unique = new Map(snapshots.flatMap(snapshot => snapshot.docs.map(item => [item.id, item])));
      result = { docs: [...unique.values()] };
    } else {
      result = { docs: [] };
    }
    const cases = result.docs.map(item => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    queueMessage.textContent = cases.length ? `共 ${cases.length} 件案件` : "目前沒有屬於授權處室的案件。";
    for (const issue of cases) staffCases.append(makeCaseCard(issue));
  } catch (error) {
    queueMessage.textContent = error.message || "案件載入失敗，請稍後重試。";
  }
}

function makeCaseCard(issue) {
  const card = document.createElement("article");
  card.className = "card";
  const head = document.createElement("div");
  head.className = "card-head";
  const titleBlock = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = issue.title || "未命名案件";
  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = `案件 ${issue.id.slice(0, 8).toUpperCase()} ・ ${issue.category || "其他"} ・ ${issue.visibility === "public" ? "公開" : "私人"}`;
  titleBlock.append(title, meta);
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = issue.status || "待處室受理";
  head.append(titleBlock, tag);
  const description = document.createElement("p");
  description.textContent = `${issue.location || "未提供地點"}\n${issue.description || ""}`;
  card.append(head, description);

  if (currentRole === "admin") {
    const assignRow = document.createElement("div");
    assignRow.className = "update-grid";
    const departmentSelect = document.createElement("select");
    const unassigned = document.createElement("option");
    unassigned.value = "";
    unassigned.textContent = "尚未指派處室";
    departmentSelect.append(unassigned);
    for (const department of adminDepartments) {
      const option = document.createElement("option");
      option.value = department;
      option.textContent = department;
      departmentSelect.append(option);
    }
    departmentSelect.value = issue.department || "";
    const assign = document.createElement("button");
    assign.type = "button";
    assign.className = "btn secondary save";
    assign.textContent = "指定／變更承辦處室";
    assign.addEventListener("click", async () => {
      assign.disabled = true;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, "cases", issue.id), { department: departmentSelect.value, updatedAt: serverTimestamp() });
        batch.update(doc(db, "privateCases", issue.id), { department: departmentSelect.value, updatedAt: serverTimestamp() });
        await batch.commit();
        queueMessage.textContent = "承辦處室已更新。";
        await loadCases();
      } catch (error) {
        assign.disabled = false;
        queueMessage.textContent = error.message || "指派失敗。";
      }
    });
    assignRow.append(departmentSelect, assign);
    card.append(assignRow);
  }

  const controls = document.createElement("div");
  controls.className = "update-grid";
  const status = document.createElement("select");
  for (const value of statuses) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    status.append(option);
  }
  status.value = statuses.includes(issue.status) ? issue.status : statuses[0];
  const expected = document.createElement("input");
  expected.type = "text";
  expected.maxLength = 100;
  expected.placeholder = "預計時間（例如：12/25）";
  expected.value = issue.expectedAt || "";
  const note = document.createElement("textarea");
  note.maxLength = 1500;
  note.minLength = 5;
  note.placeholder = "說明已完成事項、目前困難、下一步及預計時間（至少 5 字）";
  const save = document.createElement("button");
  save.type = "button";
  save.className = "btn save";
  save.textContent = "發布進度並通知回報者";
  save.addEventListener("click", async () => {
    const message = note.value.trim();
    if (message.length < 5) {
      queueMessage.textContent = "請輸入至少 5 個字的處理說明。";
      return;
    }
    save.disabled = true;
    save.textContent = "正在更新…";
    try {
      const issueRef = doc(db, "cases", issue.id);
      const privateRef = doc(db, "privateCases", issue.id);
      const progressRef = doc(collection(db, "cases", issue.id, "progress"));
      const notificationRef = doc(db, "caseNotifications", issue.id, "updates", progressRef.id);
      const progress = {
        status: status.value,
        note: message,
        expectedAt: expected.value.trim() || null,
        department: issue.department || "",
        authorRole: "校方處室",
        createdAt: serverTimestamp()
      };
      const batch = writeBatch(db);
      batch.update(issueRef, { status: status.value, latestProgress: message, expectedAt: expected.value.trim() || null, updatedAt: serverTimestamp() });
      batch.update(privateRef, { status: status.value, latestProgress: message, expectedAt: expected.value.trim() || null, updatedAt: serverTimestamp() });
      batch.set(progressRef, progress);
      batch.set(notificationRef, { caseId: issue.id, status: status.value, message, read: false, createdAt: serverTimestamp() });
      await batch.commit();
      queueMessage.textContent = "進度已發布；回報者會在「我的回報」收到站內通知。";
      await loadCases();
    } catch (error) {
      queueMessage.textContent = error.message || "進度更新失敗，請確認處室權限後重試。";
      save.disabled = false;
      save.textContent = "發布進度並通知回報者";
    }
  });
  controls.append(status, expected, note, save);
  card.append(controls);
  return card;
}

onAuthStateChanged(auth, async user => {
  currentUser = user;
  adminPanel.classList.add("hidden");
  queuePanel.classList.add("hidden");
  bootstrapGuide.classList.add("hidden");
  if (!user) {
    accessMessage.textContent = "請先使用 Google 登入。校方權限需由系統管理者核發。";
    roleMessage.textContent = "尚未登入。";
    return;
  }
  accessMessage.textContent = `已登入 ${user.email || "Google 帳號"}。`;
  try {
    const access = await getDoc(doc(db, "staffAccess", user.uid));
    if (!access.exists()) {
      roleMessage.textContent = "此帳號尚未取得處室權限。首次設定管理者需在 Firebase Console 新增一次 staffAccess 記錄。";
      document.getElementById("adminUid").textContent = user.uid;
      bootstrapGuide.classList.remove("hidden");
      return;
    }
    const data = access.data();
    currentRole = data.role;
    currentDepartments = data.departments || [];
    if (currentRole === "admin") {
      roleMessage.textContent = "系統管理者：可管理處室權限並查看全部案件。";
      adminPanel.classList.remove("hidden");
      queuePanel.classList.remove("hidden");
      await Promise.all([loadProfiles(), loadCases()]);
    } else if (currentRole === "staff") {
      roleMessage.textContent = `校方承辦人：授權處室 ${currentDepartments.join("、") || "未指定"}。`;
      queuePanel.classList.remove("hidden");
      await loadCases();
    } else {
      currentRole = "";
      roleMessage.textContent = "帳號權限設定不完整，請聯絡系統管理者。";
    }
  } catch (error) {
    roleMessage.textContent = error.message || "無法讀取帳號權限。";
  }
});

document.getElementById("profileSearch").addEventListener("input", renderProfileChoices);
document.getElementById("reloadProfiles").addEventListener("click", loadProfiles);
document.getElementById("refreshCases").addEventListener("click", loadCases);
document.getElementById("grantStaff").addEventListener("click", async () => {
  const select = document.getElementById("staffUsers");
  const uid = select.value;
  const profile = profiles.find(item => item.id === uid);
  const selectedDepartments = [...document.getElementById("staffDepartments").selectedOptions].map(option => option.value);
  const message = document.getElementById("adminMessage");
  if (!profile) { message.textContent = "請先選擇一個已登入帳號。"; return; }
  if (staffByUid.get(uid)?.role === "admin") { message.textContent = "管理者帳號不會由此表單變更。"; return; }
  if (!selectedDepartments.length) { message.textContent = "請至少選擇一個處室。"; return; }
  message.textContent = "正在核發權限…";
  try {
    await setDoc(doc(db, "staffAccess", uid), {
      role: "staff", departments: [...new Set(selectedDepartments)],
      email: profile.email, updatedAt: serverTimestamp()
    });
    message.textContent = `已授權 ${profile.email}：${selectedDepartments.join("、")}。對方重新整理工作台後生效。`;
    await loadProfiles();
  } catch (error) { message.textContent = error.message || "核發失敗。"; }
});
document.getElementById("revokeStaff").addEventListener("click", async () => {
  const uid = document.getElementById("staffUsers").value;
  const profile = profiles.find(item => item.id === uid);
  const message = document.getElementById("adminMessage");
  if (!uid || staffByUid.get(uid)?.role !== "staff") { message.textContent = "請選擇目前具有處室權限的人員。"; return; }
  message.textContent = "正在撤銷權限…";
  try {
    await deleteDoc(doc(db, "staffAccess", uid));
    message.textContent = `已撤銷 ${profile?.email || "該帳號"} 的處室權限。`;
    await loadProfiles();
  } catch (error) { message.textContent = error.message || "撤銷失敗。"; }
});
