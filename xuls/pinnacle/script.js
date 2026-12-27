/* ==========================================================================
   Pinnacle College of Business and Technology — Interactive Script
   Navigation, Scroll Reveal, WhatsApp/Email Enquiries, Lightbox
   ========================================================================== */

(() => {
  const WHATSAPP_NUMBER = "260777971685";
  const COLLEGE_EMAIL = "pinnaclecollegebat@gmail.com";

  // Sticky header & active section tracking
  const header = document.getElementById("siteHeader");
  const navToggle = document.getElementById("navToggle");
  const mobileNav = document.getElementById("mobileNav");
  const navLinks = Array.from(document.querySelectorAll(".nav__link"));
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  const handleScroll = () => {
    if (header) {
      header.classList.toggle("is-scrolled", window.scrollY > 16);
    }
    const pos = window.scrollY + 130;
    let activeId = "";
    sections.forEach((sec) => {
      if (sec.offsetTop <= pos) {
        activeId = `#${sec.id}`;
      }
    });
    navLinks.forEach((link) => {
      link.classList.toggle("is-active", link.getAttribute("href") === activeId);
    });
  };
  window.addEventListener("scroll", handleScroll, { passive: true });
  handleScroll();

  if (navToggle && mobileNav) {
    navToggle.addEventListener("click", () => {
      const open = mobileNav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", String(open));
    });
    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mobileNav.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Scroll reveal
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && revealEls.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  // Admissions Enquiry Form (WhatsApp & Email)
  const form = document.getElementById("enquiryForm");
  const emailBtn = document.getElementById("sendEmailBtn");
  const feedback = document.getElementById("formFeedback");

  const setFeedback = (msg, isError = false) => {
    if (!feedback) return;
    feedback.textContent = msg;
    feedback.classList.toggle("is-error", isError);
  };

  const buildMessage = () => {
    const name = document.getElementById("applicantName")?.value.trim() || "";
    const phone = document.getElementById("applicantPhone")?.value.trim() || "";
    const dept = document.getElementById("applicantDept")?.value || "";
    const pathway = document.getElementById("applicantPathway")?.value || "";
    const notes = document.getElementById("applicantNotes")?.value.trim() || "";

    if (!name || !phone) {
      setFeedback("Please enter your full name and phone number first.", true);
      return null;
    }

    const message = [
      "Hello Pinnacle College of Business and Technology Admissions,",
      "",
      `• Full Name: ${name}`,
      `• Phone: ${phone}`,
      `• Department: ${dept}`,
      `• Preferred Pathway: ${pathway}`,
      notes ? `• Details / O-Levels: ${notes}` : null,
      "",
      "Please share the fee schedule and admission guidance. Thank you.",
    ]
      .filter(Boolean)
      .join("\n");

    return { name, message };
  };

  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const built = buildMessage();
      if (!built) return;
      const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(built.message)}`;
      window.open(url, "_blank", "noopener,noreferrer");
      setFeedback(`Thank you, ${built.name}! Your WhatsApp enquiry to 0777 971 685 is ready.`);
    });
  }

  if (emailBtn) {
    emailBtn.addEventListener("click", () => {
      const built = buildMessage();
      if (!built) return;
      const subject = `Admissions Enquiry — ${built.name}`;
      window.location.href = `mailto:${COLLEGE_EMAIL}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(built.message)}`;
      setFeedback(`Opening your email app addressed to ${COLLEGE_EMAIL}.`);
    });
  }

  // Image Lightbox
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxClose = document.getElementById("lightboxClose");

  const closeLightbox = () => {
    if (!lightbox) return;
    lightbox.hidden = true;
    if (lightboxImg) lightboxImg.src = "";
  };

  document.querySelectorAll("[data-lightbox-src]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!lightbox || !lightboxImg) return;
      lightboxImg.src = btn.getAttribute("data-lightbox-src") || "";
      const alt = btn.getAttribute("data-lightbox-alt") || "";
      lightboxImg.alt = alt;
      if (lightboxCaption) lightboxCaption.textContent = alt;
      lightbox.hidden = false;
    });
  });

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lightbox && !lightbox.hidden) closeLightbox();
  });

  // Dynamic year
  const yearEl = document.getElementById("currentYear");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
})();
