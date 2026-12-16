import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js";
import { firebaseConfig, appCheckSiteKey } from "./firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const appCheckConfigured = Boolean(appCheckSiteKey);
if (appCheckConfigured) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(appCheckSiteKey),
    isTokenAutoRefreshEnabled: true
  });
}
export const auth = getAuth(app);
const db = getFirestore(app);
export let currentUser = null;
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });
const loginButton = document.getElementById("loginButton");
const authStatus = document.getElementById("authStatus");
const userAvatar = document.getElementById("userAvatar");

function initials(user) {
  return Array.from(user?.displayName?.trim() || "聲")[0] || "聲";
}

function showError(error) {
  const messages = {
    "auth/unauthorized-domain": "這個網站尚未列入 Firebase 授權網域。",
    "auth/operation-not-allowed": "Google 登入尚未在 Firebase 啟用。",
    "auth/popup-blocked": "瀏覽器封鎖了登入視窗，請允許此網站開啟彈出視窗後重試。",
    "auth/popup-closed-by-user": "登入視窗已關閉，尚未登入。",
    "auth/cancelled-popup-request": "登入程序已取消，請再試一次。"
  };
  authStatus.textContent = messages[error?.code] || "登入未完成，請稍後再試。";
}

loginButton.addEventListener("click", async () => {
  loginButton.disabled = true;
  authStatus.textContent = currentUser ? "正在登出…" : "正在開啟 Google 登入…";
  try {
    if (currentUser) {
      await signOut(auth);
    } else {
      await setPersistence(auth, browserLocalPersistence);
      await signInWithPopup(auth, provider);
    }
  } catch (error) {
    showError(error);
  } finally {
    loginButton.disabled = false;
  }
});

onAuthStateChanged(auth, user => {
  currentUser = user;
  loginButton.textContent = user ? "登出" : "Google 登入";
  loginButton.setAttribute("aria-label", user ? "登出 Google 帳號" : "使用 Google 登入");
  userAvatar.hidden = !user;
  if (user) {
    userAvatar.textContent = initials(user);
    userAvatar.title = "已使用 Google 帳號登入";
    authStatus.textContent = "已登入";
    void savePrivateProfile(user);
  } else {
    userAvatar.textContent = "聲";
    userAvatar.removeAttribute("title");
    authStatus.textContent = "尚未登入";
  }
});

async function savePrivateProfile(user) {
  const ref = doc(db, "profiles", user.uid);
  const profile = {
    uid: user.uid,
    email: user.email || "",
    displayName: (user.displayName || "").slice(0, 100)
  };
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, { email: profile.email, displayName: profile.displayName, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...profile, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } catch (error) {
    console.error("Private profile sync failed:", error.code);
  }
}
