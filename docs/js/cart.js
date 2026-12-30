const CART_KEY = "oc_cart_v1";

function readCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const ids = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids.map((x) => Number(x)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writeCart(ids) {
  localStorage.setItem(CART_KEY, JSON.stringify(ids));
}

function money(n) {
  const x = Number(n || 0);
  return x.toFixed(2);
}

async function getMe() {
  try {
    const r = await fetch("/api/online-courses/me", { credentials: "include" });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function fetchItems(ids) {
  if (!ids.length) return [];
  const qs = new URLSearchParams({ ids: ids.join(",") });
  const r = await fetch(`/api/online-courses/public/batch?${qs.toString()}`);
  const data = await r.json();
  return Array.isArray(data.items) ? data.items : [];
}

function render(items) {
  const list = document.getElementById("cartList");
  const msg = document.getElementById("cartMsg");
  const totalEl = document.getElementById("totalPrice");
  if (!list) return;

  list.innerHTML = "";
  if (!items.length) {
    if (msg) msg.textContent = "Your cart is empty. Go to the shop to add courses.";
    if (totalEl) totalEl.textContent = "€ 0.00";
    return;
  }
  if (msg) msg.textContent = "";

  let total = 0;
  items.forEach((it) => {
    total += Number(it.price || 0);

    const row = document.createElement("div");
    row.className = "item";
    row.innerHTML = `
      <div>
        <h3>${it.title}</h3>
        <div class="meta muted">${it.department_name} • € ${money(it.price)}</div>
      </div>
      <button class="remove" type="button">Remove</button>
    `;
    row.querySelector("button").addEventListener("click", () => {
      const ids = readCart().filter((x) => x !== Number(it.online_course_id));
      writeCart(ids);
      location.reload();
    });
    list.appendChild(row);
  });

  if (totalEl) totalEl.textContent = `€ ${money(total)}`;
}

document.addEventListener("DOMContentLoaded", async () => {
  const ids = readCart();
  const items = await fetchItems(ids);
  render(items);

  document.getElementById("checkoutBtn")?.addEventListener("click", async () => {
    const me = await getMe();
    if (!me?.authenticated || me?.role !== "student") {
      alert("You must register/login as a Student to buy courses.");
      window.location.href = "./register.html";
      return;
    }
    if (!ids.length) return;

    const r = await fetch("/api/online-courses/checkout", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: ids }),
    });

    const data = await r.json();
    if (!r.ok) {
      alert(data.error || "Checkout failed.");
      return;
    }

    // Redirect to the existing Payment Gateway page
    window.location.href = data.redirect;
  });
});
