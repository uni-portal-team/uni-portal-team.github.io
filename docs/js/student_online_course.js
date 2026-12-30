(function () {
  function esc(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  function isYouTube(url) {
    return /youtube\.com\//i.test(url) || /youtu\.be\//i.test(url);
  }

  function toYouTubeEmbed(url) {
    try {
      const u = new URL(url);
      if (u.hostname.includes("youtu.be")) {
        const id = u.pathname.replace("/", "");
        return `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
      }
      const id = u.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
    } catch {
      // ignore
    }
    return url;
  }

  function isDirectVideo(url) {
    return /\.(mp4|webm|ogg)(\?|#|$)/i.test(url);
  }

  function isGoogleDrive(url) {
    return /drive\.google\.com/i.test(url);
  }

  function toDrivePreview(url) {
    try {
      const u = new URL(url);

      // already preview
      if (u.pathname.endsWith("/preview") || u.pathname.includes("/preview")) return url;

      // /file/d/<id>/view -> /file/d/<id>/preview
      const m = u.pathname.match(/\/file\/d\/([^/]+)/);
      if (m && m[1]) return `https://drive.google.com/file/d/${m[1]}/preview`;

      // open?id=<id>
      const id = u.searchParams.get("id");
      if (id) return `https://drive.google.com/file/d/${id}/preview`;
    } catch (e) {}

    return url;
  }
  function isAparatLike(url) {
  return /aparat\.com/i.test(url) || /aparatsport\.ir/i.test(url);
}

function toAparatEmbed(url) {
  try {
    const u = new URL(url);

    // If already an embed link, keep it
    if (u.pathname.includes("/video/video/embed/") || u.href.includes("videohash/")) return url;

    // aparatsport.ir/v/<code> or aparat.com/v/<code>
    const m = u.pathname.match(/\/v\/([^/?#]+)/);
    const code = m?.[1];

    // Aparat common embed format
    if (code) {
      return `https://www.aparat.com/video/video/embed/videohash/${encodeURIComponent(
        code
      )}/vt/frame`;
    }
  } catch (e) {}

  return url;
}




  function renderPlayer(url) {
    const area = document.getElementById("playerArea");
    if (!area) return;
    area.innerHTML = "";

    if (!url) {
      area.innerHTML = `<div style="color:var(--text);padding:16px">No video</div>`;
      return;
    }

    if (isYouTube(url)) {
      const iframe = document.createElement("iframe");
      iframe.src = toYouTubeEmbed(url);
      iframe.allow =
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = true;
      area.appendChild(iframe);
      return;
    }

    if (isDirectVideo(url)) {
      const v = document.createElement("video");
      v.controls = true;
      v.src = url;
      v.playsInline = true;
      area.appendChild(v);
      return;
    }

    // Google Drive -> iframe preview
    // Google Drive -> iframe preview
    if (isGoogleDrive(url)) {
      const iframe = document.createElement("iframe");
      iframe.src = toDrivePreview(url);
      iframe.allow = "autoplay";
      iframe.allowFullscreen = true;
      area.appendChild(iframe);
      return;
    }

        // Google Drive -> iframe preview
    if (isGoogleDrive(url)) {
      const iframe = document.createElement("iframe");
      iframe.src = toDrivePreview(url);
      iframe.allow = "autoplay";
      iframe.allowFullscreen = true;
      area.appendChild(iframe);
      return;
    }

    // ✅ ADD THIS BLOCK HERE (Aparat / AparatSport)
    if (isAparatLike(url)) {
      const iframe = document.createElement("iframe");
      iframe.src = toAparatEmbed(url);
      iframe.allowFullscreen = true;
      area.appendChild(iframe);
      return;
    }

    // Fallback: iframe for other providers
    const iframe = document.createElement("iframe");
    iframe.src = url;
    iframe.allowFullscreen = true;
    area.appendChild(iframe);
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
    if (!res.ok) {
      const msg = data?.error || data?.message || "Request failed";
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function setMsg(text, kind = "") {
    const el = document.getElementById("msg");
    if (!el) return;
    el.textContent = text || "";
    el.className = `msg ${kind}`.trim();
  }

  function renderVideos(videos, selectIdx, activeIdx) {
    const list = document.getElementById("videosList");
    if (!list) return;
    list.innerHTML = "";

    if (!videos.length) {
      list.innerHTML = `<div class="muted">No videos have been added yet.</div>`;
      return;
    }

    videos.forEach((v, i) => {
      const item = document.createElement("div");
      item.className = `videoItem ${i === activeIdx ? "active" : ""}`.trim();
      item.innerHTML = `
        <div class="title">${esc(v.title || `Video ${i + 1}`)}</div>
        <div class="muted">Order: ${esc(v.display_order ?? i + 1)}</div>
      `;
      item.addEventListener("click", () => selectIdx(i));
      list.appendChild(item);
    });
  }

  function renderExamBox(status, onlineCourseId) {
    const box = document.getElementById("examBox");
    if (!box) return;

    if (!status?.has_exam) {
      box.innerHTML = `<div class="muted">No final exam is available for this course yet.</div>`;
      return;
    }

    const examId = status.exam_id;
    const threshold = Number(status.pass_threshold || 0);

    const attempt = status.attempt;
    const score = attempt?.score != null ? Number(attempt.score) : null;

    const returnUrl = `./student_online_course.html?id=${encodeURIComponent(
      onlineCourseId
    )}`;
    const takeUrl = `./student_take_exam_v2.html2?exam_id=${encodeURIComponent(
      examId
    )}&online_course_id=${encodeURIComponent(
      onlineCourseId
    )}&return=${encodeURIComponent(returnUrl)}`;

    if (status.passed) {
      box.innerHTML = `
        <div><b>✅ Passed</b></div>
        <div class="muted" style="margin-top:6px">Score: ${esc(
          score
        )} • Threshold: ${esc(threshold)}</div>
      `;
      const certPdf = status.certificate_url || null;
      const certPdfView = certPdf ? `${certPdf}#zoom=page-fit` : null;
      const certImg = !certPdf ? status.certificate_path : null;
      const certDownload =
        status.certificate_download_url ||
        (status.certificate_url ? `${status.certificate_url}?download=1` : null) ||
        (status.certificate_path ? `${status.certificate_path}?download=1` : null);

      if (certPdf || certImg) {
        box.insertAdjacentHTML(
          "beforeend",
          `
          <div class="cert">
            <div class="muted" style="margin:10px 0 6px">Certificate</div>
            ${
              certPdf
                ? `<iframe
                     src="${esc(certPdfView)}"
                     title="Certificate PDF"
                     class="certFrame"
                   ></iframe>`
                : `<img src="${esc(certImg)}" alt="Certificate" />`
            }
            ${
              certDownload
                ? `<div style="margin-top:10px">
                     <a class="btn" href="${esc(certDownload)}">Download certificate</a>
                   </div>`
                : ""
            }
          </div>
        `
        );
      }

      return;
    }

    if (attempt && (attempt.status === "submitted" || attempt.status === "graded")) {
      box.innerHTML = `
        <div><b>🧪 Exam submitted</b></div>
        <div class="muted" style="margin-top:6px">Score: ${esc(
          score
        )} • Threshold: ${esc(threshold)}</div>
        <div class="muted" style="margin-top:6px">You can take this exam only once.</div>
      `;
      return;
    }

    if (attempt && attempt.status === "in_progress") {
      box.innerHTML = `
        <div><b>🕒 Exam in progress</b></div>
        <div class="muted" style="margin-top:6px">Continue your attempt.</div>
        <div style="margin-top:10px">
          <a class="btn primary" href="${takeUrl}">Continue Exam</a>
        </div>
      `;
      return;
    }

    box.innerHTML = `
      <div class="muted">Pass threshold: ${esc(threshold)}</div>
      <div style="margin-top:10px">
        <a class="btn primary" href="${takeUrl}">Start Exam</a>
      </div>
      <div class="muted" style="margin-top:8px">You can take this exam only once.</div>
    `;
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    const id = Number(params.get("id"));
    if (!id) {
      setMsg("Invalid course id.");
      return;
    }

    setMsg("Loading course…");

    // public details (videos)
    const detailsRes = await fetch(`/api/online-courses/public/${id}`);
    const details = await detailsRes.json().catch(() => ({}));
    if (!detailsRes.ok) {
      setMsg(details.message || "Course not found.");
      return;
    }

    const course = details.course || {};
    const videos = Array.isArray(details.videos) ? details.videos : [];

    const titleEl = document.getElementById("courseTitle");
    const metaEl = document.getElementById("courseMeta");
    if (titleEl) titleEl.textContent = course.title || "Online Course";
    if (metaEl)
      metaEl.textContent = `${course.department_name || ""} • € ${Number(
        course.price || 0
      ).toFixed(2)}`;

    const nowPlaying = document.getElementById("nowPlaying");

    let active = 0;

    function selectIdx(idx) {
      active = Math.max(0, Math.min(videos.length - 1, idx));
      renderVideos(videos, selectIdx, active);
      const v = videos[active];
      console.log(v,"v");
      if (nowPlaying) nowPlaying.textContent = v ? `Now playing: ${v.title}` : "";
      renderPlayer(v?.video_url);

      const prevBtn = document.getElementById("prevBtn");
      const nextBtn = document.getElementById("nextBtn");
      if (prevBtn) prevBtn.disabled = active <= 0;
      if (nextBtn) nextBtn.disabled = active >= videos.length - 1;
    }

    document.getElementById("prevBtn")?.addEventListener("click", () => {
      selectIdx(active - 1);
    });
    document.getElementById("nextBtn")?.addEventListener("click", () => {
      selectIdx(active + 1);
    });

    renderVideos(videos, selectIdx, active);
    selectIdx(0);

    // status (ownership + exam)
    try {
      const status = await api(`/api/online-courses/${id}/status`);
      renderExamBox(status, id);
      setMsg("");
    } catch (e) {
      if (e.status === 401) {
        setMsg("Please login as a Student to access this course.");
        setTimeout(() => (window.location.href = "./login.html"), 700);
        return;
      }
      if (e.status === 403) {
        setMsg("You must buy this course first. Go to the Shop.");
        const box = document.getElementById("examBox");
        if (box) {
          box.innerHTML = `<a class="btn" href="./shop.html">Go to Shop</a>`;
        }
        return;
      }
      setMsg(e.message || "Failed to load course status.");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    init().catch((e) => {
      console.error(e);
      setMsg("Something went wrong.");
    });
  });
})();
