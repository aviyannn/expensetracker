// assets/js/guard.js
// TEMP: bypass login during development (no global variables)

(() => {
  const etSessionRaw = localStorage.getItem("et_session");
  const etSession = etSessionRaw ? JSON.parse(etSessionRaw) : null;

  if (!etSession?.uid) {
    const devSession = {
      uid: "dev_user",
      email: "dev@local",
      phone: null,
      ts: Date.now(),
    };
    localStorage.setItem("et_session", JSON.stringify(devSession));
  }
})();
