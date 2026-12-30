async function loadOwned() {
  const msg = document.getElementById("msg");
  const grid = document.getElementById("grid");
  if (!grid) return;

  msg.textContent = "Loading...";

  const r = await fetch("/api/online-courses/owned", {
    credentials: "include",
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    msg.textContent = data.error || "Please login as a Student.";
    if (r.status === 401) setTimeout(() => (window.location.href = "./login.html"), 800);
    return;
  }

  const items = Array.isArray(data.items) ? data.items : [];
  grid.innerHTML = "";

  if (!items.length) {
    msg.textContent = "No online courses yet. Buy one from the Shop.";
    return;
  }
  msg.textContent = "";

  items.forEach((c) => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <h3>${c.title}</h3>
      <div class="meta">${c.department_name}</div>
      <div class="row">
        <div class="meta">€ ${Number(c.price || 0).toFixed(2)}</div>
        <button class="btn" type="button">Open</button>
      </div>
    `;
    card.querySelector("button").addEventListener("click", () => {
      window.location.href = `./student_online_course.html?id=${encodeURIComponent(
        c.online_course_id
      )}`;
    });
    grid.appendChild(card);
  });
}

document.addEventListener("DOMContentLoaded", loadOwned);
