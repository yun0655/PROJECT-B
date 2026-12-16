import {
  getFirestore, collection, doc, writeBatch, serverTimestamp,
  query, where, orderBy, limit, onSnapshot, updateDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, app } from "./firebase-auth.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const db = getFirestore(app);
const caseForm = document.getElementById("caseForm");
const submitButton = document.getElementById("submitReport");
const formStatus = document.getElementById("formStatus");
const boardList = document.getElementById("issuesList");
const boardEmpty = document.getElementById("boardEmpty");
const boardEmptyTitle = document.getElementById("boardEmptyTitle");
const boardEmptyMessage = document.getElementById("boardEmptyMessage");
const myReportsNav = document.getElementById("myReportsNav");
const myReportsSection = document.getElementById("my-reports");
const myReportsList = document.getElementById("myReportsList");
const myReportsEmpty = document.getElementById("myReportsEmpty");
const myNotifications = document.getElementById("myNotifications");
const boardSearch = document.getElementById("boardSearch");
const statusFilter = document.getElementById("statusFilter");
let publicCases = [];
let ownerUnsubscribe = null;
let notificationUnsubscribers = [];

const normalizeCategory = value => value.replaceAll("校方", "").replaceAll("影響", "");
const formatDate = value => {
  const date = value?.toDate ? value.toDate() : value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat("zh-TW", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
    : "剛剛";
};

function cardElement(item) {
  const article = document.createElement("article");
  article.className = "issue-card";
  const meta = document.createElement("div");
  meta.className = "issue-meta";
  const category = document.createElement("span");
  category.className = "issue-tag";
  category.textContent = item.category || "其他";
  const status = document.createElement("span");
  status.className = "issue-status";
  status.textContent = item.status || "待處室受理";
  meta.append(category, status);

  const heading = document.createElement("h3");
  heading.textContent = item.title || "未命名案件";
  const description = document.createElement("p");
  description.textContent = item.description || "";
  const foot = document.createElement("div");
  foot.className = "issue-foot";
  const caseNumber = document.createElement("span");
  caseNumber.textContent = "案件編號 " + (item.caseId || item.id || "").slice(0, 8).toUpperCase();
  const location = document.createElement("span");
  location.textContent = "地點：" + (item.location || "未提供");
  const office = document.createElement("span");
  office.textContent = "處室：" + (item.department || "尚未指定");
  const created = document.createElement("span");
  created.textContent = "送出：" + formatDate(item.createdAt);
  foot.append(caseNumber, location, office, created);
  article.append(meta, heading, description, foot);
  if (item.latestProgress) {
    const update = document.createElement("p");
    update.className = "latest-progress";
    update.textContent = "最新進度：" + item.latestProgress;
    article.append(update);
  }
  if (item.expectedAt) {
    const expected = document.createElement("p");
    expected.className = "expected-at";
    expected.textContent = "預計時間：" + item.expectedAt;
    article.append(expected);
  }
  return article;
}

function renderBoard() {
  const categoryChip = document.querySelector("#categoryChips .chip.active");
  const selectedCategory = categoryChip?.textContent.trim() || "全部";
  const status = statusFilter.value;
  const keyword = boardSearch.value.trim().toLocaleLowerCase();
  const visible = publicCases.filter(item => {
    const categoryMatch = selectedCategory === "全部" ||
      normalizeCategory(item.category || "") === normalizeCategory(selectedCategory);
    const statusMatch = !status || item.status === status;
    const text = [item.title, item.description, item.location, item.department, item.latestProgress].join(" ").toLocaleLowerCase();
    return categoryMatch && statusMatch && (!keyword || text.includes(keyword));
  });
  boardList.replaceChildren(...visible.map(cardElement));
  const empty = visible.length === 0;
  boardEmpty.hidden = !empty;
  if (empty && publicCases.length) {
    boardEmptyTitle.textContent = "找不到符合條件的案件";
    boardEmptyMessage.textContent = "請調整分類、進度或搜尋關鍵字。";
  } else if (empty) {
    boardEmptyTitle.textContent = "目前沒有公開案件";
    boardEmptyMessage.textContent = "新案件選擇公開後，會出現在這裡。";
  }
}

function setFormMessage(message, type = "") {
  formStatus.textContent = message;
  formStatus.className = "form-status" + (type ? " " + type : "");
}

const publicQuery = query(collection(db, "cases"), where("visibility", "==", "public"), limit(100));
onSnapshot(publicQuery, snapshot => {
  publicCases = snapshot.docs.map(item => ({ id: item.id, ...item.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  renderBoard();
}, error => {
  boardEmpty.hidden = false;
  boardEmptyTitle.textContent = "公開案件暫時無法載入";
  boardEmptyMessage.textContent = "請稍後重新整理；目前沒有顯示未確認的資料。";
  console.error("Public case query failed:", error.code);
});

document.getElementById("categoryChips").addEventListener("click", event => {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  document.querySelectorAll("#categoryChips .chip").forEach(item => item.classList.toggle("active", item === chip));
  renderBoard();
});
boardSearch.addEventListener("input", renderBoard);
statusFilter.addEventListener("change", renderBoard);

const aiButton = document.getElementById("aiAssistButton");
const aiDialog = document.getElementById("aiDraftDialog");
const aiStatus = document.getElementById("aiStatus");
aiButton.addEventListener("click", async () => {
  if (!auth.currentUser) {
    aiStatus.textContent = "請先使用 Google 登入，再使用 AI 助理。";
    return;
  }
  const description = document.getElementById("details").value.trim();
  if (description.length < 20) {
    aiStatus.textContent = "請先輸入至少 20 個字的描述。";
    return;
  }
  aiButton.disabled = true;
  aiStatus.textContent = "AI 正在整理內容…";
  try {
    const { generateIssueDraft } = await import("./firebase-ai.js");
    const draft = await generateIssueDraft(description);
    document.getElementById("aiTitle").value = draft.title;
    document.getElementById("aiDescription").value = draft.description;
    document.getElementById("aiCategory").value = draft.category;
    document.getElementById("aiDepartment").value = draft.department;
    aiDialog.showModal();
    aiStatus.textContent = "請檢查 AI 建議，確認後再套用。";
  } catch (error) {
    aiStatus.textContent = error.message || "AI 暫時無法使用，請稍後再試。";
    console.error("AI draft failed:", error.code || error.message);
  } finally {
    aiButton.disabled = false;
  }
});
document.getElementById("applyAiDraft").addEventListener("click", () => {
  document.getElementById("title").value = document.getElementById("aiTitle").value.trim();
  document.getElementById("details").value = document.getElementById("aiDescription").value.trim();
  document.getElementById("category").value = document.getElementById("aiCategory").value;
  document.getElementById("department").value = document.getElementById("aiDepartment").value;
  aiDialog.close();
  aiStatus.textContent = "建議已套用；送出前仍可自行修改。";
});

function renderNotifications(items) {
  myNotifications.replaceChildren();
  myNotifications.hidden = items.length === 0;
  if (!items.length) return;
  const heading = document.createElement("h3");
  heading.textContent = "案件進度通知";
  myNotifications.append(heading);
  for (const item of items) {
    const notification = item.data;
    const row = document.createElement("article");
    row.className = "notification-item" + (notification.read ? " read" : "");
    const title = document.createElement("b");
    title.textContent = `案件 ${String(notification.caseId || "").slice(0, 8).toUpperCase()}・${notification.status || "進度更新"}`;
    const message = document.createElement("p");
    message.textContent = notification.message || "承辦處室已更新案件進度。";
    const date = document.createElement("small");
    date.textContent = formatDate(notification.createdAt);
    row.append(title, message, date);
    if (!notification.read) {
      const readButton = document.createElement("button");
      readButton.type = "button";
      readButton.className = "notification-read";
      readButton.textContent = "標記已讀";
      readButton.addEventListener("click", () => updateDoc(item.ref, { read: true }));
      row.append(readButton);
    }
    myNotifications.append(row);
  }
}

onAuthStateChanged(auth, user => {
  submitButton.disabled = !user;
  submitButton.firstChild.textContent = user ? "提交回報 " : "登入後提交回報 ";
  myReportsNav.hidden = !user;
  myReportsSection.hidden = !user;
  myReportsList.replaceChildren();
  myReportsEmpty.hidden = true;
  myNotifications.replaceChildren();
  myNotifications.hidden = true;
  if (ownerUnsubscribe) ownerUnsubscribe();
  notificationUnsubscribers.forEach(unsubscribe => unsubscribe());
  notificationUnsubscribers = [];
  if (!user) return;

  const reportsQuery = query(collection(db, "privateCases"), where("uid", "==", user.uid), limit(100));
  ownerUnsubscribe = onSnapshot(reportsQuery, snapshot => {
    const reports = snapshot.docs.map(item => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    myReportsList.replaceChildren(...reports.map(cardElement));
    myReportsEmpty.hidden = reports.length !== 0;
    watchOwnerNotifications(snapshot.docs);
  }, error => {
    myReportsList.replaceChildren();
    myReportsEmpty.hidden = false;
    myReportsEmpty.querySelector("b").textContent = "案件清單暫時無法載入";
    myReportsEmpty.querySelector("p").textContent = "請稍後重新整理。";
    console.error("Owner case query failed:", error.code);
  });
});

function watchOwnerNotifications(caseDocs) {
  notificationUnsubscribers.forEach(unsubscribe => unsubscribe());
  notificationUnsubscribers = [];
  const byCase = new Map();
  const paint = () => {
    const all = [...byCase.values()].flat()
      .sort((a, b) => (b.data.createdAt?.toMillis?.() || 0) - (a.data.createdAt?.toMillis?.() || 0))
      .slice(0, 10);
    renderNotifications(all);
  };
  if (!caseDocs.length) {
    renderNotifications([]);
    return;
  }
  for (const caseDoc of caseDocs) {
    const updatesQuery = query(
      collection(db, "caseNotifications", caseDoc.id, "updates"),
      orderBy("createdAt", "desc"), limit(10)
    );
    const unsubscribe = onSnapshot(updatesQuery, snapshot => {
      byCase.set(caseDoc.id, snapshot.docs.map(item => ({ id: item.id, ref: item.ref, data: item.data() })));
      paint();
    }, error => console.error("Per-case notification load failed:", error.code));
    notificationUnsubscribers.push(unsubscribe);
  }
}

caseForm.addEventListener("submit", async event => {
  event.preventDefault();
  const user = auth.currentUser;
  if (!user) {
    setFormMessage("請先使用 Google 登入，再提交案件。", "error");
    return;
  }
  if (!caseForm.reportValidity()) return;
  submitButton.disabled = true;
  setFormMessage("正在安全保存案件…");
  const visibility = caseForm.querySelector('input[name="visibility"]:checked')?.value || "private";
  const fields = {
    title: document.getElementById("title").value.trim(),
    description: document.getElementById("details").value.trim(),
    category: document.getElementById("category").value,
    location: document.getElementById("place").value.trim(),
    department: document.getElementById("department").value,
    impact: document.getElementById("impact").value,
    occurredAt: document.getElementById("date").value || null,
    visibility,
    status: "待處室受理",
    createdAt: serverTimestamp()
  };
  try {
    const publicRef = doc(collection(db, "cases"));
    const privateRef = doc(db, "privateCases", publicRef.id);
    const batch = writeBatch(db);
    batch.set(publicRef, fields);
    batch.set(privateRef, { ...fields, uid: user.uid, caseId: publicRef.id });
    await batch.commit();
    setFormMessage("案件已送出！案件編號：" + publicRef.id.slice(0, 8).toUpperCase(), "success");
    caseForm.reset();
    document.querySelector('input[name="visibility"][value="private"]').checked = true;
    document.getElementById("my-reports").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    setFormMessage("案件未能送出，表單內容已保留，請稍後重試。", "error");
    console.error("Case submission failed:", error.code);
  } finally {
    submitButton.disabled = !auth.currentUser;
  }
});

document.getElementById("attachment").disabled = true;
