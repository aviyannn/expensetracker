// web/assets/js/firebase-init.js
(() => {
  "use strict";

  const firebaseConfig = {
    apiKey: "YOUR_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID",
  };

  // Prevent double-initialization (important with multiple pages)
  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }

  window.etFirebase = {
    firebase,                
    auth: firebase.auth(),
    db: firebase.firestore(),
  };
})();
