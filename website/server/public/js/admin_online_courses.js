(function () {
  let certificateDataUrl = null;

  function esc(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || data?.message || "Request failed");
    return data;
  }

  function setText(id, t) {
    const el = document.getElementById(id);
    if (el) el.textContent = t || "";
  }

  async function loadDepartments() {
    const sel = document.getElementById("department");
    if (!sel) return;

    const r = await fetch("/admin/departments", { credentials: "include" });
    const data = await r.json().catch(() => []);
    (Array.isArray(data) ? data : []).forEach((d) => {
      const opt = document.createElement("option");
      opt.value = String(d.department_id);
      opt.textContent = d.name;
      sel.appendChild(opt);
    });
  }

  function makeVideoRow({ title = "", url = "", order = 1 } = {}) {
    const row = document.createElement("div");
    row.className = "videoRow";
    row.innerHTML = `
      <input class="vTitle" placeholder="Video title" value="${esc(title)}" />
      <input class="vUrl" placeholder="Video URL (YouTube or mp4)" value="${esc(url)}" />
      <input class="vOrder" type="number" min="1" value="${esc(order)}" />
      <button type="button" class="danger vRemove" style="
    margin: 0px 0px 12px;">Remove</button>
    `;
    row.querySelector(".vRemove").addEventListener("click", () => row.remove());
    return row;
  }

  function readVideos() {
    const wrap = document.getElementById("videosWrap");
    if (!wrap) return [];
    const rows = Array.from(wrap.querySelectorAll(".videoRow"));
    return rows
      .map((r) => {
        const title = r.querySelector(".vTitle")?.value?.trim();
        const video_url = r.querySelector(".vUrl")?.value?.trim();
        const display_order = Number(r.querySelector(".vOrder")?.value || 1);
        if (!title || !video_url) return null;
        return { title, video_url, display_order };
      })
      .filter(Boolean);
  }

  async function refreshList() {
    setText("listMsg", "Loading...");
    const data = await api("/api/online-courses/admin/list");
    const items = Array.isArray(data.items) ? data.items : [];

    const grid = document.getElementById("coursesGrid");
    if (!grid) return;
    grid.innerHTML = "";

    if (!items.length) {
      setText("listMsg", "No online courses yet.");
      return;
    }
    setText("listMsg", "");

    items.forEach((c) => {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <div class="pill">${esc(c.department_name)}</div>
        <h4 style="margin-top:10px">${esc(c.title)}</h4>
        <div class="muted">online_course_id=${esc(c.online_course_id)} • section_id=${esc(c.section_id)} • € ${Number(c.price || 0).toFixed(2)}</div>
        <div class="muted" style="margin-top:6px">Threshold: ${esc(c.pass_threshold)} • Final exam: ${c.final_exam_id ? esc(c.final_exam_id) : "—"}</div>
        <div class="row" style="margin-top:12px">
          <button type="button" class="secondary manageExam">Manage Exam</button>
        </div>
      `;
      card.querySelector(".manageExam").addEventListener("click", () => {
        const url = `/dashboards/admin/online-exams?online_course_id=${encodeURIComponent(
          c.online_course_id
        )}&section_id=${encodeURIComponent(c.section_id)}`;
        window.location.href = url;
      });
      grid.appendChild(card);
    });
  }

  function setupCertificate() {
    const input = document.getElementById("certificate");
    if (!input) return;
    input.addEventListener("change", () => {
      const f = input.files?.[0];
      if (!f) {
        certificateDataUrl = null;
        return;
      }
      const fr = new FileReader();
      fr.onload = () => {
        certificateDataUrl = String(fr.result || "");
      };
      fr.readAsDataURL(f);
    });
  }

  function setupLogout() {
    document.getElementById("logout-btn")?.addEventListener("click", async () => {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
      window.location.href = "/";
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    setupLogout();
    setupCertificate();
    await loadDepartments();

    const videosWrap = document.getElementById("videosWrap");
    videosWrap?.appendChild(makeVideoRow({ order: 1 }));

    document.getElementById("addVideoBtn")?.addEventListener("click", () => {
      const n = (videosWrap?.querySelectorAll(".videoRow")?.length || 0) + 1;
      videosWrap?.appendChild(makeVideoRow({ order: n }));
    });

    document.getElementById("refreshBtn")?.addEventListener("click", refreshList);

    document.getElementById("createForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      setText("createMsg", "Creating...");

      try {
        const title = document.getElementById("title").value.trim();
        const department_id = Number(document.getElementById("department").value);
        const price = Number(document.getElementById("price").value || 0);
        const pass_threshold = Number(document.getElementById("threshold").value || 0);
        const short_description = document.getElementById("desc").value.trim();

        const videos = readVideos();

        const payload = {
          title,
          department_id,
          price,
          short_description,
          pass_threshold,
          certificate_data_url: certificateDataUrl,
          certificate_image_base64: certificateDataUrl,
          videos,
        };

        await api("/api/online-courses/admin/create", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setText("createMsg", "✅ Created.");
        // reset
        document.getElementById("createForm").reset();
        certificateDataUrl = null;
        videosWrap.innerHTML = "";
        videosWrap.appendChild(makeVideoRow({ order: 1 }));
        await refreshList();
      } catch (err) {
        setText("createMsg", `❌ ${err.message}`);
      }
    });

    await refreshList();
  });
})();
