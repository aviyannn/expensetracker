// web/assets/js/auth.js
(() => {
  "use strict";

  // -----------------------------
  // Firebase must be initialized in firebase.js and exposed as window.etFirebase
  // window.etFirebase = { auth, db, firebase }
  // -----------------------------
  if (!window.etFirebase?.auth || !window.etFirebase?.db || !window.etFirebase?.firebase) {
    console.error("Firebase not initialized. Make sure firebase.js loads BEFORE auth.js");
    return;
  }

  const { auth, db, firebase } = window.etFirebase;

  // -----------------------------
  // Config
  // -----------------------------
  const SESSION_KEY = "et_session";
  const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

  // -----------------------------
  // DOM
  // -----------------------------
  const msgEl = document.getElementById("msg");

  // Tabs
  const emailTab = document.getElementById("emailTab");
  const phoneTab = document.getElementById("phoneTab");
  const emailSection = document.getElementById("emailSection");
  const phoneSection = document.getElementById("phoneSection");

  // Forms/buttons
  const emailForm = document.getElementById("emailForm");
  const googleBtn = document.getElementById("googleBtn");

  const sendOTPBtn = document.getElementById("sendOTPBtn");
  const phoneForm = document.getElementById("phoneForm");

  // Phone inputs
  const phoneInput = document.getElementById("phoneInput");
  const otpInput = document.getElementById("otpInput");
  const verifyOTPBtn = document.getElementById("verifyOTPBtn");

  // Create account toggle button (YOU add this in login.html)
  const createAccountLink = document.getElementById("createAccountLink");
  let forceCreateMode = false;

  // -----------------------------
  // UI helpers
  // -----------------------------
  function showMsg(text = "", ok = false) {
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.className = ok
      ? "text-center text-sm mt-5 text-emerald-300"
      : "text-center text-sm mt-5 text-rose-300";
  }

  function disable(el, isDisabled) {
    if (!el) return;
    el.disabled = !!isDisabled;
    el.style.opacity = isDisabled ? "0.7" : "1";
    el.style.cursor = isDisabled ? "not-allowed" : "pointer";
  }

  function showEmail() {
    if (!emailTab || !phoneTab || !emailSection || !phoneSection) return;
    emailTab.className = "tab-active flex-1 px-4 py-2 font-bold text-lg transition";
    phoneTab.className = "tab-inactive flex-1 px-4 py-2 font-bold text-lg transition";
    emailSection.style.display = "";
    phoneSection.style.display = "none";
  }

  function showPhone() {
    if (!emailTab || !phoneTab || !emailSection || !phoneSection) return;
    phoneTab.className = "tab-active flex-1 px-4 py-2 font-bold text-lg transition";
    emailTab.className = "tab-inactive flex-1 px-4 py-2 font-bold text-lg transition";
    emailSection.style.display = "none";
    phoneSection.style.display = "";
  }

  if (emailTab) emailTab.addEventListener("click", showEmail);
  if (phoneTab) phoneTab.addEventListener("click", showPhone);

  // -----------------------------
  // Create account toggle (button)
  // -----------------------------
  if (createAccountLink) {
    createAccountLink.addEventListener("click", () => {
      forceCreateMode = !forceCreateMode;

      createAccountLink.textContent = forceCreateMode
        ? "Cancel account creation"
        : "Create a new account";

      showMsg(
        forceCreateMode ? "Create account mode enabled" : "Create account mode disabled",
        true
      );
    });
  }

  // -----------------------------
  // Session helpers
  // -----------------------------
  function setSession(user) {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        uid: user.uid,
        email: user.email || null,
        phone: user.phoneNumber || null,
        ts: Date.now(),
      })
    );
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function getSession() {
    const s = safeJsonParse(localStorage.getItem(SESSION_KEY), null);
    if (!s?.uid || !s?.ts) return null;

    // Expire old sessions
    if (Date.now() - s.ts > SESSION_MAX_AGE_MS) {
      clearSession();
      return null;
    }
    return s;
  }

  function goDashboard() {
    window.location.href = "dashboard.html";
  }

  // If already logged in, skip login
  const existing = getSession();
  if (existing?.uid) goDashboard();

  // Keep local session synced when Firebase still has an active user
  auth.onAuthStateChanged((user) => {
    if (!user) return;
    const s = getSession();
    if (!s?.uid) setSession(user);
  });

  // -----------------------------
  // Google login
  // -----------------------------
  if (googleBtn) {
    googleBtn.addEventListener("click", async () => {
      showMsg("");
      disable(googleBtn, true);

      try {
        const provider = new firebase.auth.GoogleAuthProvider();
        const result = await auth.signInWithPopup(provider);

        setSession(result.user);

        await db.collection("users").doc(result.user.uid).set(
          {
            email: result.user.email || null,
            lastLogin: firebase.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        goDashboard();
      } catch (err) {
        showMsg(err?.message || "Google sign-in failed.");
        disable(googleBtn, false);
      }
    });
  }

  // -----------------------------
  // Email login / Create account
  // -----------------------------
  if (emailForm) {
    emailForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      showMsg("");

      const email = document.getElementById("email")?.value?.trim() || "";
      const password = document.getElementById("password")?.value?.trim() || "";
      const submitBtn = emailForm.querySelector("button[type='submit']");

      if (!email || !password) {
        showMsg("Enter email and password.");
        return;
      }
      if (password.length < 6) {
        showMsg("Password must be at least 6 characters.");
        return;
      }

      disable(submitBtn, true);

      try {
        // If create mode is ON, skip sign-in attempt and directly create account.
        if (forceCreateMode) {
          const result = await auth.createUserWithEmailAndPassword(email, password);
          setSession(result.user);

          await db.collection("users").doc(result.user.uid).set(
            { email, joined: firebase.firestore.FieldValue.serverTimestamp() },
            { merge: true }
          );

          goDashboard();
          return;
        }

        // Otherwise: normal sign-in
        const result = await auth.signInWithEmailAndPassword(email, password);
        setSession(result.user);

        await db.collection("users").doc(result.user.uid).set(
          { email, lastLogin: firebase.firestore.FieldValue.serverTimestamp() },
          { merge: true }
        );

        goDashboard();
      } catch (err) {
        const code = err?.code || "";

        // If the user doesn't exist, offer to create the account automatically (MVP-friendly)
        const canCreate = code === "auth/user-not-found" || code === "auth/invalid-credential";

        if (!canCreate) {
          showMsg(err?.message || "Login failed.");
          disable(submitBtn, false);
          return;
        }

        try {
          const result = await auth.createUserWithEmailAndPassword(email, password);
          setSession(result.user);

          await db.collection("users").doc(result.user.uid).set(
            { email, joined: firebase.firestore.FieldValue.serverTimestamp() },
            { merge: true }
          );

          goDashboard();
        } catch (err2) {
          showMsg(err2?.message || "Could not create account.");
          disable(submitBtn, false);
        }
      }
    });
  }

  // -----------------------------
  // Phone auth (OTP)
  // -----------------------------
  let recaptchaVerifier = null;

  function ensureRecaptcha() {
    if (recaptchaVerifier) return recaptchaVerifier;

    recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", {
      size: "invisible",
      callback: () => {},
    });

    return recaptchaVerifier;
  }

  if (sendOTPBtn && phoneForm) {
    sendOTPBtn.addEventListener("click", async () => {
      showMsg("");

      const phoneNumber = phoneInput?.value?.trim() || "";
      if (!phoneNumber) {
        showMsg("Enter a phone number including country code (ex: +1...).");
        return;
      }

      disable(sendOTPBtn, true);

      try {
        const verifier = ensureRecaptcha();
        const confirmationResult = await auth.signInWithPhoneNumber(phoneNumber, verifier);

        window.confirmationResult = confirmationResult;

        if (otpInput) otpInput.classList.remove("hidden");
        if (verifyOTPBtn) verifyOTPBtn.classList.remove("hidden");

        showMsg("OTP sent. Check your phone.", true);
      } catch (err) {
        // reCAPTCHA can get stuck; reset and allow retry
        try {
          recaptchaVerifier?.clear?.();
        } catch {}
        recaptchaVerifier = null;

        showMsg(err?.message || "Could not send OTP.");
        disable(sendOTPBtn, false);
      }
    });

    phoneForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      showMsg("");

      const otp = otpInput?.value?.trim() || "";
      if (!otp) {
        showMsg("Enter the OTP code.");
        return;
      }

      disable(verifyOTPBtn, true);

      try {
        const result = await window.confirmationResult.confirm(otp);

        setSession(result.user);

        await db.collection("users").doc(result.user.uid).set(
          {
            phone: result.user.phoneNumber || null,
            joined: firebase.firestore.FieldValue.serverTimestamp(),
            lastLogin: firebase.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        goDashboard();
      } catch (err) {
        showMsg(err?.message || "Invalid OTP code.");
        disable(verifyOTPBtn, false);
      }
    });
  }

  // -----------------------------
  // Util
  // -----------------------------
  function safeJsonParse(text, fallback) {
    try {
      return text ? JSON.parse(text) : fallback;
    } catch {
      return fallback;
    }
  }
})();
