import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, GoogleAuthProvider, sendPasswordResetEmail, signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, collection, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig, ADMIN_UIDS } from "./firebase-config.js";

const ready = firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("PASTE_")
  && firebaseConfig.projectId && !firebaseConfig.projectId.startsWith("YOUR_");
let auth = null, db = null, currentUser = null, studentData = {};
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
const body = appRoot.querySelector("#maSystemBody");
const status = appRoot.querySelector("#maSystemStatus");
const title = appRoot.querySelector("#maSystemTitle");
const intro = appRoot.querySelector("#maSystemIntro");
const tr = (ar, fr, en) => document.documentElement.lang === "fr" ? fr : document.documentElement.lang === "en" ? en : ar;
const course = (() => {
 const path = location.pathname.toLowerCase();
 return path.includes("html.html") ? "html" : path.includes("css.html") ? "css" :
        path.includes("js.html") ? "javascript" : path.includes("py.html") ? "python" : "home";
})();
const labels = {
 signIn: tr("تسجيل الدخول","Connexion","Sign in"), register: tr("إنشاء حساب","Créer un compte","Create account"),
 email: tr("البريد الإلكتروني","E-mail","Email"), password: tr("كلمة المرور","Mot de passe","Password"),
 name: tr("الاسم الكامل","Nom complet","Full name"), google: tr("المتابعة باستخدام Google","Continuer avec Google","Continue with Google"),
 reset: tr("نسيت كلمة المرور؟","Mot de passe oublié ?","Forgot password?"),
 logout: tr("تسجيل الخروج","Déconnexion","Sign out"), dashboard: tr("لوحة الطالب","Espace étudiant","Student dashboard"),
 progress: tr("تقدم الدورات","Progression des cours","Course progress"), done: tr("إكمال الدرس","Marquer comme terminé","Mark complete"),
 completed: tr("تم إكمال الدرس","Leçon terminée","Lesson completed"), quiz: tr("اختبار الدورة","Quiz du cours","Course quiz"),
 setup: tr("يلزم إعداد Firebase أولاً. راجع ملف README.","Firebase doit d’abord être configuré. Consultez README.","Firebase setup is required first. See README."),
};
function say(message, kind="") { status.textContent = message; status.className = "ma-system-status " + kind; }
function openPanel() { appRoot.classList.add("open"); render(); }
function closePanel() { appRoot.classList.remove("open"); }
document.querySelector("#maAccountBtn")?.addEventListener("click", openPanel);
document.querySelector("#maSystemClose").addEventListener("click", closePanel);
appRoot.addEventListener("click", e => { if (e.target === appRoot) closePanel(); });

if (ready) {
 const app = initializeApp(firebaseConfig);
 auth = getAuth(app); db = getFirestore(app);
 onAuthStateChanged(auth, async user => {
  currentUser = user;
  studentData = {};
  if (user) {
   const ref = doc(db, "students", user.uid);
   const snap = await getDoc(ref);
   if (!snap.exists()) {
    await setDoc(ref, { displayName: user.displayName || "", email: user.email || "", createdAt: serverTimestamp(), progress: {}, quizResults: {}, xp: 0, badges: [] });
   } else studentData = snap.data() || {};
   updateAccountIcon();
   if (appRoot.classList.contains("open")) render();
  } else { updateAccountIcon(); if (appRoot.classList.contains("open")) render(); }
 });
} else {
 updateAccountIcon();
}
function updateAccountIcon() {
 const btn = document.querySelector("#maAccountBtn");
 if (btn) { btn.innerHTML = currentUser ? '<i class="fa-solid fa-user-check"></i>' : '<i class="fa-regular fa-user"></i>'; btn.title = currentUser ? (currentUser.displayName || currentUser.email) : labels.signIn; }
}
function render() {
 status.textContent = "";
 if (!ready) {
  body.innerHTML = `<p class="ma-system-muted">${labels.setup}</p><div class="ma-system-actions"><button class="ma-system-btn" id="maSetupGuide">طريقة الإعداد</button></div>`;
  title.textContent = labels.signIn;
  document.querySelector("#maSetupGuide").onclick = () => location.href = "README_SETUP.html";
  return;
 }
 if (!currentUser) {
  title.textContent = labels.signIn; intro.textContent = tr("الدروس متاحة للجميع. سجّل الدخول لحفظ إنجازاتك.","Les cours sont ouverts à tous. Connectez-vous pour enregistrer vos progrès.","Lessons are open to everyone. Sign in to save your progress.");
  body.innerHTML = `
   <div class="ma-system-field"><label>${labels.email}</label><input id="maEmail" type="email" autocomplete="email"></div>
   <div class="ma-system-field"><label>${labels.password}</label><input id="maPassword" type="password" autocomplete="current-password"></div>
   <div class="ma-system-field" id="maNameField" hidden><label>${labels.name}</label><input id="maName" autocomplete="name"></div>
   <div class="ma-system-actions"><button class="ma-system-btn" id="maSignIn">${labels.signIn}</button><button class="ma-system-btn secondary" id="maRegister">${labels.register}</button><button class="ma-system-btn secondary" id="maGoogle">${labels.google}</button></div>
   <button class="ma-system-btn secondary" id="maReset" style="margin-top:10px">${labels.reset}</button>`;
  document.querySelector("#maSignIn").onclick = async () => {
   try { await signInWithEmailAndPassword(auth, val("maEmail"), val("maPassword")); say(tr("تم تسجيل الدخول.","Connexion réussie.","Signed in."),"success"); render(); }
   catch(e){ say(authError(e), "error"); }
  };
  document.querySelector("#maRegister").onclick = async () => {
   const name = val("maName"), email = val("maEmail"), password = val("maPassword");
   if (!name) { document.querySelector("#maNameField").hidden = false; say(tr("اكتب اسمك الكامل أولاً.","Saisissez d’abord votre nom complet.","Enter your name first."),"error"); return; }
   try { const cred = await createUserWithEmailAndPassword(auth,email,password); await updateProfile(cred.user,{displayName:name}); await setDoc(doc(db,"students",cred.user.uid),{displayName:name,email,createdAt:serverTimestamp(),progress:{},quizResults:{},xp:0,badges:[]}); say(tr("تم إنشاء الحساب.","Compte créé.","Account created."),"success"); render(); }
   catch(e){ say(authError(e),"error"); }
  };
  document.querySelector("#maGoogle").onclick = async () => { try { await signInWithPopup(auth,new GoogleAuthProvider()); say(tr("تم تسجيل الدخول.","Connexion réussie.","Signed in."),"success"); render(); } catch(e){say(authError(e),"error");} };
  document.querySelector("#maReset").onclick = async () => { try { const email=val("maEmail"); if(!email) throw new Error("need-email"); await sendPasswordResetEmail(auth,email); say(tr("أرسلنا رابط استعادة كلمة المرور.","Lien de réinitialisation envoyé.","Password reset link sent."),"success"); } catch(e){say(e.message==="need-email"?tr("أدخل بريدك الإلكتروني أولاً.","Saisissez votre e-mail.","Enter your email first."):authError(e),"error");} };
  return;
 }
 title.textContent = labels.dashboard;
 intro.textContent = `${currentUser.displayName || currentUser.email}`;
 const progress = studentData.progress || {};
 const total = Object.values(progress).filter(Boolean).length;
 const xp = studentData.xp || 0;
 body.innerHTML = `
  <div class="ma-dashboard-row"><div class="ma-dashboard-stat"><strong>${total}</strong><div class="ma-system-muted">${tr("دروس مكتملة","Leçons terminées","Lessons completed")}</div></div><div class="ma-dashboard-stat"><strong>${xp} XP</strong><div class="ma-system-muted">${tr("النقاط","Points","Points")}</div></div></div>
  <h3>${labels.progress}</h3><div class="ma-system-muted">${tr("تُحفظ إنجازاتك في حسابك.","Vos progrès sont enregistrés dans votre compte.","Your progress is saved to your account.")}</div>
  <div class="ma-system-actions"><button class="ma-system-btn secondary" id="maLogout">${labels.logout}</button>${ADMIN_UIDS.includes(currentUser.uid)?'<button class="ma-system-btn" id="maAdmin">Admin</button>':''}</div>`;
 document.querySelector("#maLogout").onclick = async () => { await signOut(auth); say(tr("تم تسجيل الخروج.","Déconnecté.","Signed out."),"success"); render(); };
 document.querySelector("#maAdmin")?.addEventListener("click",()=>location.href="admin.html");
}
function val(id){ return document.getElementById(id)?.value.trim() || ""; }
function authError(e) {
 const code=e?.code||"";
 const map={
 "auth/invalid-email":tr("البريد الإلكتروني غير صالح.","E-mail invalide.","Invalid email."),
 "auth/user-not-found":tr("الحساب غير موجود.","Compte introuvable.","Account not found."),
 "auth/wrong-password":tr("كلمة المرور غير صحيحة.","Mot de passe incorrect.","Incorrect password."),
 "auth/weak-password":tr("كلمة المرور يجب أن تكون 6 أحرف على الأقل.","Le mot de passe doit contenir au moins 6 caractères.","Password must be at least 6 characters."),
 "auth/email-already-in-use":tr("هذا البريد مستخدم مسبقاً.","Cet e-mail est déjà utilisé.","Email already in use."),
 "auth/popup-closed-by-user":tr("أُغلقت نافذة Google قبل إكمال الدخول.","Fenêtre Google fermée.","Google sign-in window closed.")
 };
 return map[code] || tr("تعذر إكمال العملية. تحقق من الاتصال وإعداد Firebase.","Opération impossible. Vérifiez Firebase et la connexion.","Could not complete the action. Check Firebase setup and connection.");
}
async function markLesson(key, button) {
 if (!ready) { openPanel(); return; }
 if (!currentUser) { openPanel(); say(tr("سجّل الدخول أولاً لحفظ التقدم.","Connectez-vous pour enregistrer votre progression.","Sign in to save progress."),"error"); return; }
 const safeKey = `${course}_${key}`.replace(/[.#$/[\]]/g,"_");
 try {
  const ref=doc(db,"students",currentUser.uid);
  const snap=await getDoc(ref); const data=snap.data()||{}; const progress={...(data.progress||{}),[safeKey]:true};
  await updateDoc(ref,{progress,xp:(data.xp||0)+10});
  button.textContent=labels.completed; button.classList.add("done"); button.disabled=true;
  say(tr("تم حفظ تقدمك (+10 XP).","Progression enregistrée (+10 XP).","Progress saved (+10 XP)."),"success");
 } catch(e){say(authError(e),"error");}
}
if (course !== "home") document.querySelectorAll(".html-topic, .lesson").forEach((card,index)=>{
 const key=card.dataset.lessonId || card.querySelector(".html-topic-num,.lesson-number")?.textContent?.trim() || String(index+1);
 if (!card.querySelector(".ma-complete-btn")) {
  const btn=document.createElement("button"); btn.type="button"; btn.className="ma-complete-btn"; btn.textContent=labels.done;
  btn.addEventListener("click",()=>markLesson(key,btn)); card.appendChild(btn);
 }
});

// Admin page is intentionally UID-gated in the client and must also be protected by Firestore Rules.
