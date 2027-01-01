/* ==========================================================================
   Lubono College of Business and Education (L.C.B.E.)
   Interactive Logic: Navigation, Fee Estimator, Intake Countdown,
   Pre-Admission WhatsApp / Email Submission, Scroll Reveal
   ========================================================================== */

(() => {
  const WHATSAPP_NUMBER = "260962750301";
  const COLLEGE_EMAIL = "lubonocollege24@gmail.com";
  const INTAKE_CLOSING_ISO = "2027-01-31T23:59:59+02:00";

  /* ------------------------------------------------------------------------
     ZAMEDU Portal Configuration
     - redirectUrl: destination after successful login. Keep "zamedu.html" for
       the built-in portal page, OR replace with your live ZAMEDU URL
       (e.g. "https://your-zamedu-domain.com" or "https://zamed.net").
     - authEndpoint: optional POST API URL accepting JSON
       { role, identifier, password } and returning { ok: true, name?, redirectUrl? }.
       Leave empty for local preview login mode (not real server security).
     ------------------------------------------------------------------------ */
  const ZAMEDU_CONFIG = {
    redirectUrl: "https://zamed.josephjokas17.workers.dev/login?institution=lubono-college-business-education",
    authEndpoint: "",
    sessionKey: "lcbe_zamedu_session",
  };

  const FEES = {
    diploma: { label: "Diploma", perTerm: 3500 },
    certificate: { label: "Certificate", perTerm: 2500 },
    form: 150,
  };

  /* ------------------------------------------------------------------------
     Sticky Header & Active Navigation State
     ------------------------------------------------------------------------ */
  const header = document.getElementById("siteHeader");
  const navToggle = document.getElementById("navToggle");
  const mobileNav = document.getElementById("mobileNav");
  const navLinks = Array.from(document.querySelectorAll(".nav__link"));
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  const handleScroll = () => {
    if (header) {
      header.classList.toggle("is-scrolled", window.scrollY > 18);
    }
    const scrollPos = window.scrollY + 130;
    let activeId = "";
    sections.forEach((sec) => {
      if (sec.offsetTop <= scrollPos) {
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

  /* ------------------------------------------------------------------------
     Scroll Reveal Animations
     ------------------------------------------------------------------------ */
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
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  /* ------------------------------------------------------------------------
     Interactive Tuition & Fee Estimator
     ------------------------------------------------------------------------ */
  let selectedLevel = "diploma";
  const levelButtons = document.querySelectorAll("[data-fee-level]");
  const termSelect = document.getElementById("feeTerms");
  const includeFormCheckbox = document.getElementById("includeFormFee");
  const totalEl = document.getElementById("feeTotal");
  const breakdownEl = document.getElementById("feeBreakdown");

  const formatKwacha = (amount) =>
    `K${amount.toLocaleString("en-ZM")}`;

  const updateFeeEstimate = () => {
    if (!totalEl || !breakdownEl || !termSelect || !includeFormCheckbox) return;
    const terms = Math.max(1, Number(termSelect.value) || 1);
    const includeForm = includeFormCheckbox.checked;
    const info = FEES[selectedLevel];
    const tuition = info.perTerm * terms;
    const formFee = includeForm ? FEES.form : 0;
    const grandTotal = tuition + formFee;

    totalEl.textContent = formatKwacha(grandTotal);
    const termWord = terms === 1 ? "term" : "terms";
    breakdownEl.textContent = includeForm
      ? `${info.label}: ${formatKwacha(info.perTerm)} × ${terms} ${termWord} (${formatKwacha(tuition)}) + K150 application form.`
      : `${info.label}: ${formatKwacha(info.perTerm)} × ${terms} ${termWord} (excludes K150 form).`;
  };

  levelButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedLevel = btn.dataset.feeLevel;
      levelButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      updateFeeEstimate();
    });
  });

  if (termSelect) termSelect.addEventListener("change", updateFeeEstimate);
  if (includeFormCheckbox) {
    includeFormCheckbox.addEventListener("change", updateFeeEstimate);
  }
  updateFeeEstimate();

  /* ------------------------------------------------------------------------
     Quick-Select Programme from Cards
     ------------------------------------------------------------------------ */
  const levelSelect = document.getElementById("applicantLevel");
  const applyTriggers = document.querySelectorAll("[data-select-level]");
  applyTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const value = trigger.dataset.selectLevel;
      if (levelSelect && value) {
        levelSelect.value = value;
      }
      // Also sync fee estimator
      if (FEES[value]) {
        selectedLevel = value;
        levelButtons.forEach((b) => {
          const active = b.dataset.feeLevel === value;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        updateFeeEstimate();
      }
    });
  });

  /* ------------------------------------------------------------------------
     January 2027 Intake Countdown
     ------------------------------------------------------------------------ */
  const countdownEl = document.getElementById("intakeCountdown");
  const daysEl = document.getElementById("cdDays");
  const hoursEl = document.getElementById("cdHours");
  const minsEl = document.getElementById("cdMins");
  const secsEl = document.getElementById("cdSecs");

  const pad = (n) => String(Math.max(0, Math.floor(n))).padStart(2, "0");

  const updateCountdown = () => {
    if (!countdownEl) return;
    const target = new Date(INTAKE_CLOSING_ISO).getTime();
    const diff = target - Date.now();

    if (diff <= 0) {
      countdownEl.innerHTML =
        '<p class="countdown-message">The January 2027 intake deadline has passed. Contact Admissions on <strong>0962750301</strong> for late registration or the next intake.</p>';
      return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    const secs = Math.floor((diff / 1000) % 60);

    if (daysEl) daysEl.textContent = String(days);
    if (hoursEl) hoursEl.textContent = pad(hours);
    if (minsEl) minsEl.textContent = pad(mins);
    if (secsEl) secsEl.textContent = pad(secs);
  };

  updateCountdown();
  setInterval(updateCountdown, 1000);

  /* ------------------------------------------------------------------------
     Pre-Admission Inquiry Form (WhatsApp & Email Dispatch)
     ------------------------------------------------------------------------ */
  const form = document.getElementById("admissionForm");
  const feedback = document.getElementById("formFeedback");
  const emailBtn = document.getElementById("sendEmailBtn");

  const buildApplicationMessage = () => {
    const fullName = document.getElementById("applicantName")?.value.trim() || "";
    const phone = document.getElementById("applicantPhone")?.value.trim() || "";
    const email = document.getElementById("applicantEmail")?.value.trim() || "";
    const levelKey = document.getElementById("applicantLevel")?.value || "diploma";
    const quals = document.getElementById("applicantQualifications")?.value.trim() || "";
    const notes = document.getElementById("applicantNotes")?.value.trim() || "";

    const levelInfo = FEES[levelKey] || FEES.diploma;
    const message = [
      "Hello Lubono College of Business and Education Admissions,",
      "",
      "I would like to apply for the January 2027 Intake:",
      `• Full Name: ${fullName}`,
      `• Phone: ${phone}`,
      email ? `• Email: ${email}` : null,
      `• Programme Level: ${levelInfo.label} (K${levelInfo.perTerm.toLocaleString("en-ZM")}/term)`,
      `• Qualifications: ${quals || "To be shared with application form"}`,
      notes ? `• Additional Notes: ${notes}` : null,
      "",
      "Please share details on purchasing the K150 application form and completing my admission. Thank you.",
    ]
      .filter((line) => line !== null)
      .join("\n");

    return { fullName, phone, message, levelLabel: levelInfo.label };
  };

  const showFeedback = (text, isError = false) => {
    if (!feedback) return;
    feedback.textContent = text;
    feedback.classList.add("is-visible");
    feedback.classList.toggle("is-error", isError);
  };

  const validateForm = () => {
    const fullName = document.getElementById("applicantName")?.value.trim();
    const phone = document.getElementById("applicantPhone")?.value.trim();
    if (!fullName || !phone) {
      showFeedback(
        "Please enter your full name and phone number before sending your inquiry.",
        true
      );
      return false;
    }
    return true;
  };

  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!validateForm()) return;
      const { fullName, message, levelLabel } = buildApplicationMessage();
      const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      showFeedback(
        `Thank you, ${fullName}! Your ${levelLabel} inquiry is ready in WhatsApp (+260 962 750 301). Press send in WhatsApp to reach Admissions.`
      );
    });
  }

  if (emailBtn) {
    emailBtn.addEventListener("click", () => {
      if (!validateForm()) return;
      const { fullName, message, levelLabel } = buildApplicationMessage();
      const subject = `January 2027 Intake Inquiry — ${levelLabel} (${fullName})`;
      const mailUrl = `mailto:${COLLEGE_EMAIL}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(message)}`;
      window.location.href = mailUrl;
      showFeedback(
        `Opening your email app addressed to ${COLLEGE_EMAIL} with your ${levelLabel} inquiry details.`
      );
    });
  }

  /* ------------------------------------------------------------------------
     ZAMEDU Portal Login Modal & Authentication Flow
     ------------------------------------------------------------------------ */
  const loginModal = document.getElementById("loginModal");
  const openLoginBtns = document.querySelectorAll("[data-open-login]");
  const closeLoginBtns = document.querySelectorAll("[data-close-login]");
  const roleBtns = document.querySelectorAll("[data-login-role]");
  const loginIdentifierLabel = document.getElementById("loginIdentifierLabel");
  const loginIdentifier = document.getElementById("loginIdentifier");
  const loginPassword = document.getElementById("loginPassword");
  const togglePwdBtn = document.getElementById("toggleLoginPassword");
  const loginRemember = document.getElementById("loginRemember");
  const loginHelpBtn = document.getElementById("loginHelpBtn");
  const loginForm = document.getElementById("zameduLoginForm");
  const loginSubmitBtn = document.getElementById("loginSubmitBtn");
  const loginFeedback = document.getElementById("loginFeedback");

  let selectedRole = "student";
  let lastFocusedEl = null;

  const setLoginFeedback = (text, isError = false) => {
    if (!loginFeedback) return;
    loginFeedback.textContent = text;
    loginFeedback.classList.add("is-visible");
    loginFeedback.classList.toggle("is-error", isError);
  };

  const openLoginModal = () => {
    if (!loginModal) return;
    lastFocusedEl = document.activeElement;
    if (mobileNav && mobileNav.classList.contains("is-open")) {
      mobileNav.classList.remove("is-open");
      if (navToggle) navToggle.setAttribute("aria-expanded", "false");
    }
    loginModal.hidden = false;
    document.body.classList.add("modal-open");
    if (loginFeedback) {
      loginFeedback.classList.remove("is-visible", "is-error");
      loginFeedback.textContent = "";
    }
    setTimeout(() => {
      if (loginIdentifier) loginIdentifier.focus();
    }, 30);
  };

  const closeLoginModal = () => {
    if (!loginModal || loginModal.hidden) return;
    loginModal.hidden = true;
    document.body.classList.remove("modal-open");
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  };

  openLoginBtns.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      window.location.href = ZAMEDU_CONFIG.redirectUrl;
    });
  });

  closeLoginBtns.forEach((btn) => {
    btn.addEventListener("click", closeLoginModal);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && loginModal && !loginModal.hidden) {
      closeLoginModal();
    }
  });

  roleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedRole = btn.dataset.loginRole || "student";
      roleBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      if (loginIdentifierLabel && loginIdentifier) {
        if (selectedRole === "staff") {
          loginIdentifierLabel.textContent = "Staff ID or College Email *";
          loginIdentifier.placeholder = "e.g. STAFF-014 or lubonocollege24@gmail.com";
        } else {
          loginIdentifierLabel.textContent = "Student ID or Email *";
          loginIdentifier.placeholder = "e.g. LCBE-2027-001 or you@example.com";
        }
      }
    });
  });

  if (togglePwdBtn && loginPassword) {
    togglePwdBtn.addEventListener("click", () => {
      const showing = loginPassword.type === "text";
      loginPassword.type = showing ? "password" : "text";
      togglePwdBtn.setAttribute("aria-pressed", String(!showing));
      togglePwdBtn.setAttribute(
        "aria-label",
        showing ? "Show password" : "Hide password"
      );
    });
  }

  if (loginHelpBtn) {
    loginHelpBtn.addEventListener("click", () => {
      setLoginFeedback(
        "Need your ZAMEDU login details or password reset? Contact Admissions on 0962 750 301 / 0974 594 423 or email lubonocollege24@gmail.com."
      );
    });
  }

  const persistSession = (session, remember) => {
    try {
      const raw = JSON.stringify(session);
      if (remember) {
        localStorage.setItem(ZAMEDU_CONFIG.sessionKey, raw);
        sessionStorage.removeItem(ZAMEDU_CONFIG.sessionKey);
      } else {
        sessionStorage.setItem(ZAMEDU_CONFIG.sessionKey, raw);
        localStorage.removeItem(ZAMEDU_CONFIG.sessionKey);
      }
    } catch {
      // Ignore storage quota errors in restricted browsing modes.
    }
  };

  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const identifier = loginIdentifier ? loginIdentifier.value.trim() : "";
      const password = loginPassword ? loginPassword.value : "";
      const remember = Boolean(loginRemember && loginRemember.checked);

      if (!identifier || !password) {
        setLoginFeedback(
          "Please enter both your ID/email and password to sign in.",
          true
        );
        return;
      }

      if (password.length < 4) {
        setLoginFeedback(
          "Password must be at least 4 characters long.",
          true
        );
        return;
      }

      if (loginSubmitBtn) {
        loginSubmitBtn.disabled = true;
        loginSubmitBtn.textContent = "Signing in...";
      }

      try {
        let targetUrl = ZAMEDU_CONFIG.redirectUrl;
        let displayName = identifier;

        if (ZAMEDU_CONFIG.authEndpoint) {
          const res = await fetch(ZAMEDU_CONFIG.authEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              role: selectedRole,
              identifier,
              password,
            }),
          });

          const data = await res.json().catch(() => ({}));
          if (!res.ok || data.ok === false) {
            throw new Error(
              data.message || "Invalid credentials. Please check your ID and password."
            );
          }

          displayName = data.name || identifier;
          if (data.redirectUrl) {
            targetUrl = data.redirectUrl;
          }
        }

        persistSession(
          {
            identifier,
            displayName,
            role: selectedRole,
            signedInAt: new Date().toISOString(),
            demoMode: !ZAMEDU_CONFIG.authEndpoint,
          },
          remember
        );

        setLoginFeedback(
          "Login successful! Redirecting you to the ZAMEDU portal..."
        );

        setTimeout(() => {
          window.location.href = targetUrl;
        }, 650);
      } catch (err) {
        setLoginFeedback(
          err instanceof Error
            ? err.message
            : "Could not complete sign-in. Please try again.",
          true
        );
        if (loginSubmitBtn) {
          loginSubmitBtn.disabled = false;
          loginSubmitBtn.textContent = "Sign In to ZAMEDU";
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     Dynamic Copyright Year
     ------------------------------------------------------------------------ */
  const yearEl = document.getElementById("currentYear");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();
