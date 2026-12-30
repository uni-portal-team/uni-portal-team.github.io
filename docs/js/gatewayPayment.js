document.addEventListener("DOMContentLoaded", async () => {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");
  const mode = params.get("mode") || "enrollment";

  const timeEl = document.getElementById("timeLeft");
  const merchantName = document.getElementById("merchantName");
  const merchantSite = document.getElementById("merchantSite");
  const merchantCode = document.getElementById("merchantCode");
  const courseInfo = document.getElementById("courseInfo");
  const semesterInfo = document.getElementById("semesterInfo");
  const amountInfo = document.getElementById("amountInfo");

  const captchaText = document.getElementById("captchaText");
  const regenCaptcha = document.getElementById("regenCaptcha");
  const captchaInput = document.getElementById("captcha");

  const payBtn = document.getElementById("payBtn");
  const cancelBtn = document.getElementById("cancelBtn");

  const cardParts = Array.from(document.querySelectorAll(".cardPart"));
  const pin2 = document.getElementById("pin2");
  const cvv2 = document.getElementById("cvv2");
  const expMonth = document.getElementById("expMonth");
  const expYear = document.getElementById("expYear");

  // simple keypad writes into focused input
  let focusedInput = null;
  [...cardParts, pin2, cvv2, expMonth, expYear, captchaInput].forEach((el) => {
    el.addEventListener("focus", () => (focusedInput = el));
  });

  function genCaptcha() {
    const n = Math.floor(10000 + Math.random() * 90000);
    captchaText.textContent = String(n);
  }
  genCaptcha();
  regenCaptcha.addEventListener("click", genCaptcha);

  // build keypad
  const keysWrap = document.getElementById("keys");
  const nums = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
  nums.forEach((n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "key";
    b.textContent = n;
    b.addEventListener("click", () => {
      if (!focusedInput) return;
      if (
        focusedInput.maxLength > 0 &&
        focusedInput.value.length >= focusedInput.maxLength
      )
        return;
      focusedInput.value += n;
    });
    keysWrap.appendChild(b);
  });

  document.getElementById("clearBtn").addEventListener("click", () => {
    if (focusedInput) focusedInput.value = "";
  });
  document.getElementById("backBtn").addEventListener("click", () => {
    if (!focusedInput) return;
    focusedInput.value = focusedInput.value.slice(0, -1);
  });

  if (!token) {
    alert("Missing token.");
    window.location.href = mode === "online_courses" ? "./cart.html" : "./studentPayments.html";
    return;
  }

  // Load gateway details
  let details;
  try {
    const res = await fetch(
      `/gateway/details?token=${encodeURIComponent(token)}&mode=${encodeURIComponent(
        mode
      )}`,
      { credentials: "include" }
    );
    details = await res.json();
    if (!res.ok) {
      alert(details.message || "Invalid/expired token.");
      window.location.href = mode === "online_courses" ? "./cart.html" : "./studentPayments.html";
      return;
    }
  } catch {
    alert("Failed to load gateway.");
    window.location.href = mode === "online_courses" ? "./cart.html" : "./studentPayments.html";
    return;
  }

  merchantName.textContent = details.merchant?.name || "-";
  merchantSite.textContent = details.merchant?.website || "-";
  merchantCode.textContent = details.merchant?.merchant_code || "-";

  if (mode === "online_courses") {
    const items = Array.isArray(details.items) ? details.items : [];
    if (items.length === 1) {
      courseInfo.textContent = items[0].course_title;
    } else {
      courseInfo.innerHTML = items.map((i) => `• ${i.course_title}`).join("<br>");
    }
    semesterInfo.textContent = "ONLINE";
  } else {
    courseInfo.textContent = `${details.course.course_title} (Section ${details.course.section_id})`;
    semesterInfo.textContent = details.course.semester;
  }
  amountInfo.textContent = `${Number(details.amount).toFixed(2)}`;

  // Countdown
  const expireAt = new Date(details.expires_at).getTime();
  const timer = setInterval(() => {
    const now = Date.now();
    const diff = Math.max(0, expireAt - now);
    const mm = String(Math.floor(diff / 60000)).padStart(2, "0");
    const ss = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
    timeEl.textContent = `${mm}:${ss}`;
    if (diff <= 0) {
      clearInterval(timer);
      alert("Time expired.");
      window.location.href = mode === "online_courses" ? "./cart.html" : "./studentPayments.html";
    }
  }, 250);

  function basicValidate() {
    const card = cardParts.map((i) => i.value.trim()).join("");
    if (card.length !== 16) return "Card number must be 16 digits.";
    if (!pin2.value.trim()) return "PIN2 is required.";
    if (!cvv2.value.trim()) return "CVV2 is required.";
    if (expMonth.value.trim().length !== 2 || expYear.value.trim().length !== 2)
      return "Expiry date is required (MM/YY).";
    if (captchaInput.value.trim() !== captchaText.textContent.trim())
      return "Security code is incorrect.";
    return null;
  }

  payBtn.addEventListener("click", async () => {
    const err = basicValidate();
    if (err) return alert(err);

    const res = await fetch("/gateway/confirm", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, mode: mode === "online_courses" ? "online_courses" : undefined }),
    });

    const data = await res.json();
    if (!res.ok) return alert(data.message || "Payment failed.");

    window.location.href = data.redirect;
  });

  cancelBtn.addEventListener("click", async () => {
    const res = await fetch("/gateway/cancel", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, mode: mode === "online_courses" ? "online_courses" : undefined }),
    });
    const data = await res.json();
    window.location.href = data.redirect || (mode === "online_courses" ? "./cart.html" : "./studentPayments.html");
  });
});
