document.addEventListener("DOMContentLoaded", () => {
  const svg = document.getElementById("gpaSpark");
  const studentLine = document.getElementById("studentLine");
  const deptLine = document.getElementById("deptLine");
  const studentArea = document.getElementById("studentArea");
  const deptArea = document.getElementById("deptArea");
  const labelsWrap = document.getElementById("sparkLabels");
  const msg = document.getElementById("gpaChartMsg");

  if (
    !svg ||
    !studentLine ||
    !deptLine ||
    !studentArea ||
    !deptArea ||
    !labelsWrap
  )
    return;

  function showMsg(text) {
    if (!msg) return;
    msg.style.display = "block";
    msg.textContent = text;
  }

  async function api(url) {
    const res = await fetch(url, { credentials: "include" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(data?.error || data?.message || "Request failed");
    return data;
  }

  // Map series => SVG points
  function buildPoints(values, width, height, padX, padY, minY, maxY) {
    const n = values.length;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    return values.map((v, i) => {
      const x = n === 1 ? padX + usableW / 2 : padX + (usableW * i) / (n - 1);
      const t = (v - minY) / (maxY - minY || 1); // 0..1
      const y = padY + usableH * (1 - t);
      return { x, y };
    });
  }

  function linePath(points) {
    if (!points.length) return "";
    if (points.length === 1) {
      // draw a small flat segment
      const p = points[0];
      return `M ${p.x - 8} ${p.y} L ${p.x + 8} ${p.y}`;
    }
    return (
      "M " +
      points.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" L ")
    );
  }

  function areaPath(points, baseY) {
    if (!points.length) return "";
    const line = linePath(points);
    const first = points[0];
    const last = points[points.length - 1];
    return `${line} L ${last.x.toFixed(2)} ${baseY.toFixed(
      2
    )} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`;
  }

  function setLabels(labels) {
    labelsWrap.innerHTML = labels
      .map((s) => `<span>${String(s)}</span>`)
      .join("");
  }

  async function render() {
    try {
      const data = await api("/student/gpa/series");
      console.log(data, "data");

      const labels = Array.isArray(data.labels) ? data.labels : [];
      const student = Array.isArray(data.student) ? data.student : [];
      const dept = Array.isArray(data.dept_avg) ? data.dept_avg : [];

      if (!labels.length || !student.length || !dept.length) {
        showMsg("Not enough GPA data to draw the chart yet.");
        return;
      }

      setLabels(labels);

      // SVG sizing from viewBox
      const vb = svg.getAttribute("viewBox").split(" ").map(Number);
      const width = vb[2] || 240;
      const height = vb[3] || 92;

      // Determine min/max (GPA usually 0..4; keep some headroom)
      const all = [...student, ...dept]
        .map((x) => Number(x))
        .filter((x) => Number.isFinite(x));
      if (!all.length) {
        showMsg("No numeric GPA values available.");
        return;
      }

      const minY = Math.max(0, Math.min(...all) - 0.2);
      const maxY = Math.min(4, Math.max(...all) + 0.2);

      const padX = 10;
      const padY = 12;
      const baseY = height - padY;

      const studentPts = buildPoints(
        student,
        width,
        height,
        padX,
        padY,
        minY,
        maxY
      );
      const deptPts = buildPoints(dept, width, height, padX, padY, minY, maxY);

      // Update paths
      studentLine.setAttribute("d", linePath(studentPts));
      deptLine.setAttribute("d", linePath(deptPts));
      studentArea.setAttribute("d", areaPath(studentPts, baseY));
      deptArea.setAttribute("d", areaPath(deptPts, baseY));

      // re-trigger draw animation
      [studentLine, deptLine].forEach((p) => {
        p.style.animation = "none";
        // force reflow
        void p.getBoundingClientRect();
        p.style.animation = "";
      });
    } catch (e) {
      console.error(e);
      showMsg("Failed to load GPA chart data.");
    }
  }

  render();
});
