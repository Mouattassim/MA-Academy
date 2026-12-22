import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, GoogleAuthProvider, sendPasswordResetEmail, signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig, ADMIN_UIDS } from "./firebase-config.js";

const ready = !!(firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("PASTE_") && firebaseConfig.projectId && !firebaseConfig.projectId.startsWith("YOUR_"));
let auth = null, db = null, currentUser = null, studentData = { xp: 0 };
const appRoot = document.createElement("div");
appRoot.className = "ma-system-overlay";
appRoot.id = "maSystemOverlay";
appRoot.innerHTML = `
 <div class="ma-system-panel" role="dialog" aria-modal="true" aria-labelledby="maSystemTitle">
  <button class="ma-system-close" id="maSystemClose" aria-label="Close">×</button>
  <h2 id="maSystemTitle">حساب الطالب</h2>
  <p class="ma-system-muted" id="maSystemIntro">سجّل الدخول لحفظ تقدمك ونتائج اختباراتك.</p>
  <div id="maSystemBody"></div><p class="ma-system-status" id="maSystemStatus" aria-live="polite"></p>
 </div>`;
document.body.appendChild(appRoot);
const body = appRoot.querySelector("#maSystemBody"), status = appRoot.querySelector("#maSystemStatus"), title = appRoot.querySelector("#maSystemTitle"), intro = appRoot.querySelector("#maSystemIntro");
const tr = (ar, fr, en) => document.documentElement.lang === "fr" ? fr : document.documentElement.lang === "en" ? en : ar;
const labels = {
 signIn: tr("تسجيل الدخول","Connexion","Sign in"), register: tr("إنشاء حساب","Créer un compte","Create account"),
 email: tr("البريد الإلكتروني","E-mail","Email"), password: tr("كلمة المرور","Mot de passe","Password"),
 name: tr("الاسم الكامل","Nom complet","Full name"), google: tr("المتابعة باستخدام Google","Continuer avec Google","Continue with Google"),
 reset: tr("نسيت كلمة المرور؟","Mot de passe oublié ?","Forgot password?"), logout: tr("تسجيل الخروج","Déconnexion","Sign out"),
 dashboard: tr("حساب الطالب","Compte étudiant","Student account"), xp: "XP",
 more: tr("تعلّم المزيد","En apprendre plus","Learn more"), choose: tr("اختر لغة البرمجة التي تريد تعلّمها","Choisissez le langage à apprendre","Choose a programming language to learn"),
 back: tr("العودة إلى الحساب","Retour au compte","Back to account"), setup: tr("يلزم إعداد Firebase أولاً.","Firebase doit d’abord être configuré.","Firebase setup is required first.")
};
const languages = [
 {id:"html",name:"HTML",desc:tr("بناء هيكل صفحات الويب","Structure des pages web","Build web page structure"),href:"html.html",icon:"fa-brands fa-html5"},
 {id:"css",name:"CSS",desc:tr("تصميم وتنسيق المواقع","Style et mise en page","Style and design websites"),href:"css.html",icon:"fa-brands fa-css3-alt"},
 {id:"javascript",name:"JavaScript",desc:tr("إضافة التفاعل والبرمجة","Ajouter de l’interactivité","Add interactivity"),href:"js.html",icon:"fa-brands fa-js"},
 {id:"python",name:"Python",desc:tr("تعلّم البرمجة من البداية","Apprendre à programmer","Learn programming from scratch"),href:"py.html",icon:"fa-brands fa-python"}
];
function say(message, kind="") { status.textContent = message; status.className = "ma-system-status " + kind; }
function openPanel() { appRoot.classList.add("open"); render(); }
function closePanel() {
 // The login screen is mandatory until Firebase confirms an authenticated user.
 if (ready && !currentUser) return;
 appRoot.classList.remove("open");
 }
document.querySelector("#maAccountBtn")?.addEventListener("click", openPanel);
document.querySelector("#maSystemClose").addEventListener("click", closePanel);
appRoot.addEventListener("click", e => { if (e.target === appRoot && (!ready || currentUser)) closePanel(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && (!ready || currentUser)) closePanel(); });

if (ready) {
 const app = initializeApp(firebaseConfig);
 auth = getAuth(app); db = getFirestore(app);
 onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (user) await ensureStudentRecord(user);
  updateAccountIcon();
  if (!user) {
   // Ask visitors to sign in as soon as they enter any page using this shared script.
   openPanel();
   const closeButton = document.querySelector("#maSystemClose");
   if (closeButton) closeButton.hidden = true;
  } else {
   const closeButton = document.querySelector("#maSystemClose");
   if (closeButton) closeButton.hidden = false;
   if (appRoot.classList.contains("open")) render();
  }
 });
} else updateAccountIcon();

async function ensureStudentRecord(user) {
 try {
  const ref = doc(db, "students", user.uid), snap = await getDoc(ref);
  if (!snap.exists()) {
   await setDoc(ref, { displayName: user.displayName || "", email: user.email || "", createdAt: serverTimestamp(), progress: {}, quizResults: {}, xp: 0, badges: [] }, { merge: true });
   studentData = { xp: 0 };
  } else studentData = snap.data() || { xp: 0 };
 } catch (e) { console.warn("Could not load student profile", e); studentData = { xp: 0 }; }
}
async function refreshStudentData() {
 if (!currentUser || !db) return;
 try { const snap = await getDoc(doc(db, "students", currentUser.uid)); studentData = snap.exists() ? snap.data() : { xp: 0 }; }
 catch (e) { console.warn("Could not refresh XP", e); }
}
function updateAccountIcon() {
 const btn = document.querySelector("#maAccountBtn"); if (!btn) return;
 const photo = currentUser?.photoURL || currentUser?.providerData?.find(p => p.providerId === "google.com")?.photoURL || "";
 btn.replaceChildren(); btn.title = currentUser ? (currentUser.displayName || currentUser.email || labels.dashboard) : labels.signIn; btn.setAttribute("aria-label", btn.title);
 if (currentUser && photo) {
  const img = document.createElement("img"); img.className = "ma-account-avatar"; img.src = photo; img.alt = "Profile photo"; img.referrerPolicy = "no-referrer";
  img.onerror = () => { img.remove(); const icon = document.createElement("i"); icon.className = "fa-regular fa-user"; btn.appendChild(icon); }; btn.appendChild(img);
 } else { const icon = document.createElement("i"); icon.className = "fa-regular fa-user"; btn.appendChild(icon); }
}
function render() {
 status.textContent = "";
 if (!ready) { title.textContent = labels.signIn; intro.textContent = labels.setup; body.innerHTML = `<p class="ma-system-muted">${labels.setup}</p>`; return; }
 if (!currentUser) {
  title.textContent = labels.signIn; intro.textContent = tr("يرجى تسجيل الدخول أو إنشاء حساب للمتابعة إلى MA Academy.","Connectez-vous ou créez un compte pour accéder à MA Academy.","Please sign in or create an account to continue to MA Academy.");
  body.innerHTML = `
   <div class="ma-system-field"><label>${labels.email}</label><input id="maEmail" type="email" autocomplete="email"></div>
   <div class="ma-system-field"><label>${labels.password}</label><input id="maPassword" type="password" autocomplete="current-password"></div>
   <div class="ma-system-field" id="maNameField" hidden><label>${labels.name}</label><input id="maName" autocomplete="name"></div>
   <div class="ma-system-actions"><button class="ma-system-btn" id="maSignIn">${labels.signIn}</button><button class="ma-system-btn secondary" id="maRegister">${labels.register}</button><button class="ma-system-btn secondary" id="maGoogle">${labels.google}</button></div>
   <button class="ma-system-btn secondary" id="maReset" style="margin-top:10px">${labels.reset}</button>`;
  document.querySelector("#maSignIn").onclick = async () => { try { await signInWithEmailAndPassword(auth, val("maEmail"), val("maPassword")); } catch(e) { say(authError(e), "error"); } };
  document.querySelector("#maRegister").onclick = async () => {
   const name = val("maName"), email = val("maEmail"), password = val("maPassword");
   if (!name) { document.querySelector("#maNameField").hidden = false; say(tr("اكتب اسمك الكامل أولاً.","Saisissez d’abord votre nom complet.","Enter your name first."),"error"); return; }
   try { const cred = await createUserWithEmailAndPassword(auth,email,password); await updateProfile(cred.user,{displayName:name}); await ensureStudentRecord(cred.user); render(); }
   catch(e) { say(authError(e),"error"); }
  };
  document.querySelector("#maGoogle").onclick = async () => { try { await signInWithPopup(auth,new GoogleAuthProvider()); } catch(e) { say(authError(e),"error"); } };
  document.querySelector("#maReset").onclick = async () => { try { const email=val("maEmail"); if(!email) throw new Error("need-email"); await sendPasswordResetEmail(auth,email); say(tr("أرسلنا رابط استعادة كلمة المرور.","Lien de réinitialisation envoyé.","Password reset link sent."),"success"); } catch(e) { say(e.message==="need-email"?tr("أدخل بريدك الإلكتروني أولاً.","Saisissez votre e-mail.","Enter your email first."):authError(e),"error"); } };
  return;
 }
 showProfile();
}
function showProfile() {
 title.textContent = labels.dashboard; intro.textContent = tr("مرحباً بعودتك!","Heureux de vous revoir !","Welcome back!");
 const name = currentUser.displayName || tr("طالب MA Academy","Étudiant MA Academy","MA Academy student");
 body.innerHTML = `
  <div class="ma-profile-head"><div class="ma-profile-avatar">${currentUser.photoURL ? `<img src="${escapeAttr(currentUser.photoURL)}" alt="">` : `<i class="fa-regular fa-user"></i>`}</div><div class="ma-profile-ident"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(currentUser.email || "")}</span></div></div>
  <div class="ma-dashboard-row"><div class="ma-dashboard-stat"><strong>${Number(studentData.xp || 0)} XP</strong><span>${tr("نقاط الخبرة","Points d’expérience","Experience points")}</span></div></div>
  <div class="ma-system-actions"><button class="ma-system-btn" id="maLearnMore">${labels.more}</button><button class="ma-system-btn secondary" id="maLogout">${labels.logout}</button>${ADMIN_UIDS.includes(currentUser.uid)?'<button class="ma-system-btn secondary" id="maAdmin">Admin</button>':''}</div>`;
 document.querySelector("#maLearnMore").onclick = showLanguagePicker;
 document.querySelector("#maLogout").onclick = async () => { try { await signOut(auth); } catch(e) { say(authError(e),"error"); } };
 document.querySelector("#maAdmin")?.addEventListener("click",()=>location.href="admin.html");
}
function showLanguagePicker() {
 title.textContent = labels.more; intro.textContent = labels.choose;
 body.innerHTML = `<div class="ma-language-grid">${languages.map(l => `<a class="ma-language-card" href="${l.href}"><span class="ma-language-icon"><i class="${l.icon}"></i></span><span class="ma-language-copy"><strong>${l.name}</strong><small>${l.desc}</small></span><i class="fa-solid fa-arrow-up-right-from-square ma-language-arrow"></i></a>`).join("")}</div><div class="ma-system-actions"><button class="ma-system-btn secondary" id="maBackProfile">${labels.back}</button></div>`;
 document.querySelector("#maBackProfile").onclick = showProfile;
}
function val(id) { return document.getElementById(id)?.value.trim() || ""; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function escapeAttr(s) { return escapeHtml(s); }
function authError(e) {
 const code=e?.code||""; const map={
 "auth/invalid-email":tr("البريد الإلكتروني غير صالح.","E-mail invalide.","Invalid email."),
 "auth/user-not-found":tr("الحساب غير موجود.","Compte introuvable.","Account not found."),
 "auth/wrong-password":tr("كلمة المرور غير صحيحة.","Mot de passe incorrect.","Incorrect password."),
 "auth/weak-password":tr("كلمة المرور يجب أن تكون 6 أحرف على الأقل.","Le mot de passe doit contenir au moins 6 caractères.","Password must be at least 6 characters."),
 "auth/email-already-in-use":tr("هذا البريد مستخدم مسبقاً.","Cet e-mail est déjà utilisé.","Email already in use."),
 "auth/popup-closed-by-user":tr("أُغلقت نافذة Google قبل إكمال الدخول.","Fenêtre Google fermée.","Google sign-in window closed.")
 }; return map[code] || tr("تعذر إكمال العملية. تحقق من الاتصال وإعداد Firebase.","Opération impossible. Vérifiez Firebase et la connexion.","Could not complete the action. Check Firebase setup and connection.");
}
async function markLesson(key, button) {
 if (!ready || !currentUser) { openPanel(); if (ready) say(tr("سجّل الدخول أولاً لحفظ التقدم.","Connectez-vous pour enregistrer votre progression.","Sign in first to save progress."),"error"); return; }
 const path = location.pathname.toLowerCase();
 const course = path.includes("html.html") ? "html" : path.includes("css.html") ? "css" : path.includes("js.html") ? "javascript" : path.includes("py.html") ? "python" : "home";
 const safeKey = `${course}_${key}`.replace(/[.#$/[\]]/g,"_");
 try {
  const ref=doc(db,"students",currentUser.uid), snap=await getDoc(ref), data=snap.data()||{};
  if ((data.progress||{})[safeKey]) { button.textContent=tr("تم إكمال الدرس","Leçon terminée","Lesson completed"); button.classList.add("done"); button.disabled=true; return; }
  const progress={...(data.progress||{}),[safeKey]:true}; await updateDoc(ref,{progress,xp:(Number(data.xp)||0)+10});
  studentData={...data,progress,xp:(Number(data.xp)||0)+10}; button.textContent=tr("تم إكمال الدرس","Leçon terminée","Lesson completed"); button.classList.add("done"); button.disabled=true;
  say(tr("تم حفظ تقدمك (+10 XP).","Progression enregistrée (+10 XP).","Progress saved (+10 XP)."),"success");
 } catch(e) { say(authError(e),"error"); }
}

// Award XP only once for each successfully checked practice in each course.
async function awardPracticeXP(lessonIndex) {
 if (!ready || !currentUser || !db) {
  openPanel();
  if (ready) say(tr("سجّل الدخول أولاً حتى تحفظ نقاطك.","Connectez-vous pour enregistrer vos points.","Sign in first to save your XP."), "error");
  return { awarded:false, reason:"signin" };
 }
 const path = location.pathname.toLowerCase();
 const course = path.includes("html.html") ? "html" : path.includes("css.html") ? "css" : path.includes("js.html") ? "javascript" : path.includes("py.html") ? "python" : "course";
 const key = `practice_${course}_${String(lessonIndex).replace(/[^a-zA-Z0-9_-]/g,"_")}`;
 const ref = doc(db, "students", currentUser.uid);
 try {
  const outcome = await runTransaction(db, async transaction => {
   const snap = await transaction.get(ref);
   const data = snap.exists() ? (snap.data() || {}) : {};
   const progress = data.progress || {};
   if (progress[key]) return { awarded:false, xp:Number(data.xp)||0 };
   const xp = (Number(data.xp)||0) + 10;
   transaction.set(ref, { progress:{...progress, [key]:true}, xp }, { merge:true });
   return { awarded:true, xp };
  });
  await refreshStudentData();
  if (outcome.awarded) {
   say(tr("ممتاز! حصلت على +10 XP.","Bravo ! Vous avez gagné +10 XP.","Great! You earned +10 XP."), "success");
  } else {
   say(tr("لقد حصلت على نقاط هذا الدرس سابقاً؛ لا يمكن تكرارها.","Vous avez déjà obtenu les points de cette leçon.","You already earned XP for this lesson."), "success");
  }
  return outcome;
 } catch (e) {
  console.warn("Could not award practice XP", e);
  say(authError(e), "error");
  return { awarded:false, reason:"error" };
 }
}

window.MAAcademy = { refreshStudentData, awardPracticeXP };
