// web/assets/js/landing.js
(() => {
  "use strict";

  // -----------------------------
  // Typewriter animation
  // -----------------------------
  const el = document.getElementById("typewriter");
  if (!el) return;

  const text = "Track & Split Expenses Effortlessly";
  let index = 0;
  let typingStarted = false;

  // Respect users who prefer reduced motion
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  function typeWriter() {
    if (index > text.length) return;
    el.textContent = text.slice(0, index);
    index++;
    setTimeout(typeWriter, 38);
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (typingStarted) return;
    typingStarted = true;

    if (prefersReducedMotion) {
      el.textContent = text;
    } else {
      typeWriter();
    }
  });

  // -----------------------------
  // Smooth scroll for anchors
  // -----------------------------
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (e) => {
      const hash = link.getAttribute("href");
      if (!hash || hash === "#") return;

      const target = document.querySelector(hash);
      if (!target) return;

      e.preventDefault();
      target.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    });
  });
})();
