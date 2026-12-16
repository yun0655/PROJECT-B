import {
  getFirestore, collection, doc, writeBatch, serverTimestamp,
  query, where, orderBy, limit, onSnapshot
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
const boardSearch = document.getElementById("boardSearch");
const statusFilter = document.getElementById("statusFilter");
let publicCases = [];
let ownerUnsubscribes = [];
let legacyReports = [];
let currentReports = [];

const normalizeCategory = value => value.replaceAll("校方", "").replaceAll("影響", "");
const formatDate = value => {
  const date = value?.toDate ? value.toDate() : value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat("zh-TW", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
    : "剛剛";
};

function cardElement(item, isMine = false) {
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
    const text = [item.title, item.description, item.location, item.department].join(" ").toLocaleLowerCase();
    return categoryMatch && statusMatch && (!keyword || text.includes(keyword));
  });
  boardList.replaceChildren(...visible.map(item => cardElement(item)));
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

onAuthStateChanged(auth, user => {
  submitButton.disabled = !user;
  myReportsNav.hidden = !user;
  myReportsSection.hidden = !user;
  myReportsList.replaceChildren();
  myReportsEmpty.hidden = true;
  ownerUnsubscribes.forEach(unsubscribe => unsubscribe());
  ownerUnsubscribes = [];
  legacyReports = [];
  currentReports = [];
  if (!user) return;

  const legacyReportsQuery = query(
    collection(db, "caseOwners", user.uid, "cases"),
    orderBy("createdAt", "desc"),
    limit(100)
  );
  const renderMyReports = () => {
    const reportsById = new Map();
    [...legacyReports, ...currentReports].forEach(item => reportsById.set(item.id, item));
    const reports = [...reportsById.values()].sort((a, b) =>
      (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
    );
    myReportsList.replaceChildren(...reports.map(item => cardElement(item, true)));
    myReportsEmpty.hidden = reports.length !== 0;
  };
  const legacyUnsubscribe = onSnapshot(legacyReportsQuery, snapshot => {
    legacyReports = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderMyReports();
  }, error => {
    myReportsList.replaceChildren();
    myReportsEmpty.hidden = false;
    myReportsEmpty.querySelector("b").textContent = "案件清單暫時無法載入";
    myReportsEmpty.querySelector("p").textContent = "請稍後重新整理。";
    console.error("Owner case query failed:", error.code);
  });
  const currentReportsQuery = query(
    collection(db, "privateCases"), where("uid", "==", user.uid), limit(100)
  );
  const currentUnsubscribe = onSnapshot(currentReportsQuery, snapshot => {
    currentReports = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderMyReports();
  }, error => console.error("Current owner case query failed:", error.code));
  ownerUnsubscribes = [legacyUnsubscribe, currentUnsubscribe];
});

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
  const visibility = caseForm.querySelector('input[name="visibility"]:checked')?.value || "public";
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
    const ownerRef = doc(db, "caseOwners", user.uid, "cases", publicRef.id);
    const batch = writeBatch(db);
    batch.set(publicRef, fields);
    batch.set(ownerRef, { ...fields, uid: user.uid, caseId: publicRef.id });
    await batch.commit();
    setFormMessage("案件已送出！案件編號：" + publicRef.id.slice(0, 8).toUpperCase(), "success");
    caseForm.reset();
    document.querySelector('input[name="visibility"][value="public"]').checked = true;
    document.getElementById("my-reports").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    setFormMessage("案件未能送出，表單內容已保留，請稍後重試。", "error");
    console.error("Case submission failed:", error.code);
  } finally {
    submitButton.disabled = !auth.currentUser;
  }
});

document.getElementById("attachment").disabled = true;
