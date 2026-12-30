const express = require("express");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const zlib = require("zlib");

const db = require("../db");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// -----------------------------
// Helpers
// -----------------------------

function parseIdList(raw) {
  if (!raw) return [];
  return String(raw)
    .split(",")
    .map((s) => Number(String(s).trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

// Optional auth (shop can be viewed by guests)
function optionalAuth(req, _res, next) {
  const jwt = require("jsonwebtoken");
  const token = req.cookies?.token || req.headers?.authorization?.split(" ")[1];
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded?.id && decoded?.role) {
      req.user = { id: decoded.id, email: decoded.email, role: decoded.role };
    }
  } catch {
    // ignore
  }
  next();
}

function ensureAdmin(req, res) {
  if (!req.user || req.user.role !== "admin") {
    res.status(403).json({ message: "Admin access required" });
    return false;
  }
  return true;
}

function safeFilename(name) {
  return String(name || "certificate.png")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 100);
}

// -----------------------------
// Certificate storage (base64/dataURL -> file)
// -----------------------------

const certDir = path.join(__dirname, "../public/uploads/certificates");
fs.mkdirSync(certDir, { recursive: true });
const defaultCertificateTemplatePdf = path.join(certDir, "certificate.pdf");

function saveCertificateFromDataUrl(dataUrl, originalName) {
  if (!dataUrl) return null;

  // Accept either full data URL or raw base64
  let base64 = String(dataUrl);
  let ext = "png";

  const m = base64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (m) {
    const mime = m[1].toLowerCase();
    base64 = m[2];
    if (mime.includes("jpeg") || mime.includes("jpg")) ext = "jpg";
    else if (mime.includes("png")) ext = "png";
    else if (mime.includes("webp")) ext = "webp";
  }

  const buf = Buffer.from(base64, "base64");
  if (!buf.length) return null;

  const filename = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}_${safeFilename(
    originalName
  )}`.replace(/\.(png|jpg|jpeg|webp)$/i, "") + `.${ext}`;

  const full = path.join(certDir, filename);
  fs.writeFileSync(full, buf);

  return `/uploads/certificates/${filename}`;
}

function escapePdfText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/\r/g, " ")
    .replace(/\n/g, " ");
}

function formatScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/\.?0+$/, "");
}

function formatIssueDate(value) {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function shortText(value, maxLen = 80) {
  const s = String(value ?? "").trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(0, maxLen - 3))}...`;
}

function wrapTextByWords(text, maxChars = 56, maxLines = 2) {
  const source = String(text ?? "").trim();
  if (!source) return [];

  const words = source.split(/\s+/);
  const lines = [];
  let line = "";

  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length <= maxChars) {
      line = next;
      continue;
    }

    if (line) lines.push(line);
    line = w;
    if (lines.length >= maxLines - 1) break;
  }

  if (line && lines.length < maxLines) lines.push(line);
  if (!lines.length) lines.push(source.slice(0, maxChars));

  if (lines.length > maxLines) return lines.slice(0, maxLines);

  const consumed = lines.join(" ").length;
  if (consumed < source.length) {
    const lastIdx = lines.length - 1;
    lines[lastIdx] = shortText(lines[lastIdx], Math.max(6, maxChars - 3));
  }

  return lines;
}

function approxTextWidth(text, fontSize, factor = 0.52) {
  return String(text ?? "").length * Number(fontSize || 0) * factor;
}

function centerTextX(text, fontSize, pageWidth, factor = 0.52) {
  const w = approxTextWidth(text, fontSize, factor);
  const x = (pageWidth - w) / 2;
  return Number.isFinite(x) ? Math.max(40, x) : 40;
}

function pdfText({ font = "F1", size = 12, x = 40, y = 40, color = [0, 0, 0], text = "" }) {
  const [r, g, b] = color;
  return `BT /${font} ${size} Tf ${r} ${g} ${b} rg 1 0 0 1 ${x} ${y} Tm (${escapePdfText(
    text
  )}) Tj ET`;
}

function buildPdfBufferFromObjects(objects) {
  const chunks = [];
  let cursor = 0;
  const offsets = [0];

  function push(text) {
    chunks.push(text);
    cursor += Buffer.byteLength(text, "utf8");
  }

  push("%PDF-1.4\n");
  for (let i = 1; i < objects.length; i += 1) {
    offsets[i] = cursor;
    push(`${i} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = cursor;
  push(`xref\n0 ${objects.length}\n`);
  push("0000000000 65535 f \n");
  for (let i = 1; i < objects.length; i += 1) {
    push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return Buffer.from(chunks.join(""), "utf8");
}

function buildDynamicCertificatePdf({
  studentName,
  studentEmail,
  studentNumber,
  courseTitle,
  score,
  passThreshold,
  issuedAt,
  certificateNumber,
}) {
  // Design in a large coordinate space, then scale to a laptop-friendly page.
  const layoutWidth = 1190;
  const layoutHeight = 842;
  const pageWidth = 842;
  const pageHeight = 595;
  const scale = Math.min(pageWidth / layoutWidth, pageHeight / layoutHeight);
  const offsetX = (pageWidth - layoutWidth * scale) / 2;
  const offsetY = (pageHeight - layoutHeight * scale) / 2;

  const safeName = shortText(studentName || "Student", 44);
  const safeEmail = shortText(studentEmail || "-", 64);
  const safeStudentNumber = shortText(studentNumber || "-", 24);
  const safeIssueDate = formatIssueDate(issuedAt);
  const safeCertificateNumber = shortText(certificateNumber || "-", 40);
  const safeScore = formatScore(score);
  const safeThreshold = formatScore(passThreshold);
  const courseLines = wrapTextByWords(courseTitle || "Online Course", 50, 2);

  const stream = [];

  // New built-in template background.
  stream.push("0.940 0.965 0.992 rg");
  stream.push(`0 0 ${layoutWidth} ${layoutHeight} re f`);
  stream.push("0.137 0.212 0.380 rg");
  stream.push(`0 ${layoutHeight - 82} ${layoutWidth} 82 re f`);
  stream.push(`0 0 ${layoutWidth} 64 re f`);
  stream.push("1 1 1 rg");
  stream.push("70 80 1050 680 re f");
  stream.push("0.137 0.212 0.380 RG");
  stream.push("3.2 w");
  stream.push("70 80 1050 680 re S");
  stream.push("0.804 0.663 0.290 RG");
  stream.push("1.4 w");
  stream.push("92 102 1006 636 re S");
  stream.push("0.917 0.949 0.985 rg");
  stream.push("70 140 1050 70 re f");

  stream.push(
    pdfText({
      font: "F2",
      size: 42,
      x: centerTextX("CERTIFICATE OF COMPLETION", 42, layoutWidth, 0.58),
      y: 630,
      color: [0.137, 0.212, 0.380],
      text: "CERTIFICATE OF COMPLETION",
    })
  );

  stream.push(
    pdfText({
      font: "F1",
      size: 24,
      x: centerTextX("This certifies that", 24, layoutWidth, 0.47),
      y: 572,
      color: [0.23, 0.28, 0.36],
      text: "This certifies that",
    })
  );

  stream.push(
    pdfText({
      font: "F2",
      size: 56,
      x: centerTextX(safeName, 56, layoutWidth, 0.56),
      y: 500,
      color: [0.09, 0.13, 0.23],
      text: safeName,
    })
  );

  stream.push("0.804 0.663 0.290 RG");
  stream.push("2 w");
  stream.push("250 490 m 940 490 l S");

  stream.push(
    pdfText({
      font: "F1",
      size: 23,
      x: centerTextX("has successfully passed the final exam for", 23, layoutWidth, 0.47),
      y: 442,
      color: [0.23, 0.28, 0.36],
      text: "has successfully passed the final exam for",
    })
  );

  let courseY = 396;
  for (const line of courseLines) {
    stream.push(
      pdfText({
        font: "F2",
        size: 31,
        x: centerTextX(line, 31, layoutWidth, 0.55),
        y: courseY,
        color: [0.11, 0.18, 0.31],
        text: line,
      })
    );
    courseY -= 36;
  }

  stream.push(
    pdfText({
      font: "F1",
      size: 19,
      x: centerTextX(
        `Final Exam Score: ${safeScore}   |   Pass Threshold: ${safeThreshold}`,
        19,
        layoutWidth,
        0.50
      ),
      y: 300,
      color: [0.15, 0.19, 0.27],
      text: `Final Exam Score: ${safeScore}   |   Pass Threshold: ${safeThreshold}`,
    })
  );

  stream.push(
    pdfText({
      font: "F1",
      size: 15,
      x: 130,
      y: 172,
      color: [0.26, 0.31, 0.39],
      text: `Issued: ${safeIssueDate}`,
    })
  );
  stream.push(
    pdfText({
      font: "F1",
      size: 15,
      x: 130,
      y: 146,
      color: [0.26, 0.31, 0.39],
      text: `Student No: ${safeStudentNumber}`,
    })
  );
  stream.push(
    pdfText({
      font: "F1",
      size: 15,
      x: 130,
      y: 120,
      color: [0.26, 0.31, 0.39],
      text: `Email: ${safeEmail}`,
    })
  );
  stream.push(
    pdfText({
      font: "F1",
      size: 15,
      x: 760,
      y: 120,
      color: [0.26, 0.31, 0.39],
      text: `Certificate No: ${safeCertificateNumber}`,
    })
  );

  stream.push("0.804 0.663 0.290 RG");
  stream.push("1 w");
  stream.push("120 196 m 1070 196 l S");

  const contentStream = [
    "q",
    `${scale.toFixed(6)} 0 0 ${scale.toFixed(6)} ${offsetX.toFixed(4)} ${offsetY.toFixed(4)} cm`,
    ...stream,
    "Q",
  ].join("\n");
  const contentLength = Buffer.byteLength(contentStream, "utf8");

  const objects = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = "<< /Type /Pages /Count 1 /Kids [3 0 R] >>";
  objects[3] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`;
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>";
  objects[6] = `<< /Length ${contentLength} >>\nstream\n${contentStream}\nendstream`;

  return buildPdfBufferFromObjects(objects);
}

function parsePdfStructure(pdfText) {
  const sx = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(pdfText);
  if (!sx) throw new Error("PDF startxref not found");

  const startxref = Number(sx[1]);
  if (!Number.isFinite(startxref) || startxref <= 0 || startxref >= pdfText.length) {
    throw new Error("Invalid PDF startxref");
  }

  const tail = pdfText.slice(startxref);
  if (!tail.startsWith("xref")) throw new Error("Classic xref table not found");

  const trailerPos = tail.indexOf("trailer");
  if (trailerPos < 0) throw new Error("PDF trailer not found");

  const xrefBlock = tail.slice(4, trailerPos);
  const lines = xrefBlock
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries = new Map();
  let i = 0;
  while (i < lines.length) {
    const section = lines[i].match(/^(\d+)\s+(\d+)$/);
    if (!section) {
      i += 1;
      continue;
    }

    const startObj = Number(section[1]);
    const count = Number(section[2]);
    i += 1;
    for (let k = 0; k < count && i < lines.length; k += 1, i += 1) {
      const e = lines[i].match(/^(\d{10})\s+(\d{5})\s+([fn])$/);
      if (!e) continue;
      entries.set(startObj + k, {
        offset: Number(e[1]),
        gen: Number(e[2]),
        inUse: e[3] === "n",
      });
    }
  }

  const trailerMatch = /trailer\s*<<([\s\S]*?)>>/m.exec(tail);
  if (!trailerMatch) throw new Error("Trailer dictionary missing");
  const trailer = trailerMatch[1];

  const rootRef = /\/Root\s+(\d+\s+\d+\s+R)/.exec(trailer)?.[1] || "1 0 R";
  const infoRef = /\/Info\s+(\d+\s+\d+\s+R)/.exec(trailer)?.[1] || null;
  const idMatch = /\/ID\s*\[\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\]/.exec(trailer);
  const ids = idMatch ? [idMatch[1], idMatch[2]] : null;

  return { startxref, entries, rootRef, infoRef, ids };
}

function extractPdfObjectMap(pdfBuffer, meta) {
  const pdfText = pdfBuffer.toString("latin1");
  const liveObjects = [...meta.entries.entries()]
    .filter(([, e]) => e.inUse && e.offset > 0)
    .sort((a, b) => a[1].offset - b[1].offset);

  const objectMap = new Map();
  for (let i = 0; i < liveObjects.length; i += 1) {
    const [objId, entry] = liveObjects[i];
    const start = entry.offset;
    const end = i + 1 < liveObjects.length ? liveObjects[i + 1][1].offset : meta.startxref;
    if (!(start >= 0 && end > start)) continue;

    const segment = pdfText.slice(start, end);
    const head = /^\s*(\d+)\s+(\d+)\s+obj\b/.exec(segment);
    if (!head) continue;

    const objPos = segment.indexOf("obj", head.index);
    if (objPos < 0) continue;
    let bodyStart = objPos + 3;
    if (segment.slice(bodyStart, bodyStart + 2) === "\r\n") bodyStart += 2;
    else if (segment[bodyStart] === "\n" || segment[bodyStart] === "\r") bodyStart += 1;

    const endObj = segment.lastIndexOf("endobj");
    if (endObj < 0) continue;
    const body = segment.slice(bodyStart, endObj).replace(/\s+$/, "");
    objectMap.set(objId, body);
  }

  return objectMap;
}

function buildPdfFromObjectMap(objectMap, meta) {
  const maxId = Math.max(...[...objectMap.keys()].map((n) => Number(n)));
  const offsets = Array(maxId + 1).fill(0);
  const chunks = [];
  let cursor = 0;

  const push = (data) => {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), "latin1");
    chunks.push(buf);
    cursor += buf.length;
  };

  push("%PDF-1.4\n");

  for (let id = 1; id <= maxId; id += 1) {
    if (!objectMap.has(id)) continue;
    offsets[id] = cursor;
    push(`${id} 0 obj\n`);
    push(objectMap.get(id));
    push("\nendobj\n");
  }

  const xrefOffset = cursor;
  push(`xref\n0 ${maxId + 1}\n`);
  push("0000000000 65535 f \n");
  for (let id = 1; id <= maxId; id += 1) {
    if (offsets[id] > 0) {
      push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    } else {
      push("0000000000 00000 f \n");
    }
  }

  let trailer = `trailer\n<< /Size ${maxId + 1} /Root ${meta.rootRef}`;
  if (meta.infoRef) trailer += ` /Info ${meta.infoRef}`;
  if (meta.ids && meta.ids.length === 2) {
    trailer += ` /ID [ <${meta.ids[0]}> <${meta.ids[1]}> ]`;
  }
  trailer += " >>\n";
  push(trailer);
  push(`startxref\n${xrefOffset}\n%%EOF`);

  return Buffer.concat(chunks);
}

function resolveCertificateTemplatePath(certificatePathFromDb) {
  if (fs.existsSync(defaultCertificateTemplatePdf)) {
    return defaultCertificateTemplatePdf;
  }

  if (!certificatePathFromDb) return null;
  const rel = String(certificatePathFromDb).replace(/^\//, "");
  const abs = path.join(__dirname, "../public", rel);
  if (/\.pdf$/i.test(abs) && fs.existsSync(abs)) return abs;
  return null;
}

function fillTemplateCertificatePdf(templatePath, {
  studentName,
  studentEmail,
  studentNumber,
  courseTitle,
  score,
  passThreshold,
  issuedAt,
  certificateNumber,
}) {
  const templateBuffer = fs.readFileSync(templatePath);
  const templateText = templateBuffer.toString("latin1");
  const meta = parsePdfStructure(templateText);
  const objectMap = extractPdfObjectMap(templateBuffer, meta);

  if (!objectMap.has(3) || !objectMap.has(4)) {
    throw new Error("Unsupported certificate template structure");
  }

  const contentBody = objectMap.get(3);
  const streamMatch = /^(<<[\s\S]*?>>)\s*stream\r?\n([\s\S]*?)\r?\nendstream\s*$/.exec(contentBody);
  if (!streamMatch) throw new Error("Template content stream missing");

  const dict = streamMatch[1];
  const compressed = Buffer.from(streamMatch[2], "latin1");
  let decoded;
  try {
    decoded = zlib.inflateSync(compressed).toString("latin1");
  } catch {
    decoded = zlib.inflateRawSync(compressed).toString("latin1");
  }

  // Remove visible placeholders from the template.
  decoded = decoded
    .replace(/\(OF LOREM IPSUM\)\s*Tj/g, "() Tj")
    .replace(/\(DATE\)\s*Tj/g, "() Tj")
    .replace(/\(SECRETARY\)\s*Tj/g, "() Tj");

  const safeName = shortText(studentName || "Student", 42);
  const safeCourse = shortText(courseTitle || "Online Course", 54);
  const safeDate = formatIssueDate(issuedAt);
  const safeScore = formatScore(score);
  const safeThreshold = formatScore(passThreshold);
  const safeStudentNo = shortText(studentNumber || "-", 24);
  const safeEmail = shortText(studentEmail || "-", 44);
  const safeCertNo = shortText(certificateNumber || "-", 36);

  const nameSize = 30;
  const nameX = centerTextX(safeName, nameSize, 792, 0.50);
  const courseText = `Course: ${safeCourse}`;
  const scoreText = `Score: ${safeScore} / ${safeThreshold}`;
  const certText = `Cert #: ${safeCertNo}`;

  const overlay = [
    "q",
    pdfText({
      font: "Fdyn",
      size: nameSize,
      x: nameX,
      y: 399.9541,
      color: [0.2274510, 0.3333333, 0.4392157],
      text: safeName,
    }),
    pdfText({
      font: "Fdyn",
      size: 13,
      x: centerTextX(courseText, 13, 792, 0.50),
      y: 228.5,
      color: [0.2274510, 0.3333333, 0.4392157],
      text: courseText,
    }),
    pdfText({
      font: "Fdyn",
      size: 8,
      x: 189.552,
      y: 124.136,
      color: [0.2890676, 0.4100006, 0.5146217],
      text: safeDate,
    }),
    pdfText({
      font: "Fdyn",
      size: 8,
      x: 521.0,
      y: 124.136,
      color: [0.2890676, 0.4100006, 0.5146217],
      text: scoreText,
    }),
    pdfText({
      font: "Fdyn",
      size: 8,
      x: 189.552,
      y: 111.8,
      color: [0.2890676, 0.4100006, 0.5146217],
      text: `Student #: ${safeStudentNo}`,
    }),
    pdfText({
      font: "Fdyn",
      size: 8,
      x: 189.552,
      y: 100.0,
      color: [0.2890676, 0.4100006, 0.5146217],
      text: safeEmail,
    }),
    pdfText({
      font: "Fdyn",
      size: 8,
      x: 521.0,
      y: 111.8,
      color: [0.2890676, 0.4100006, 0.5146217],
      text: certText,
    }),
    "Q",
  ].join("\n");

  decoded = `${decoded}\n${overlay}\n`;
  const newCompressed = zlib.deflateSync(Buffer.from(decoded, "latin1"));

  const newDict = /\/Length\s+\d+/.test(dict)
    ? dict.replace(/\/Length\s+\d+/, `/Length ${newCompressed.length}`)
    : dict.replace(/>>\s*$/, ` /Length ${newCompressed.length} >>`);

  objectMap.set(3, `${newDict}\nstream\n${newCompressed.toString("latin1")}\nendstream`);

  let resourcesBody = objectMap.get(4);
  if (!/\/Fdyn\s+\d+\s+0\s+R/.test(resourcesBody)) {
    const xObjIdx = resourcesBody.indexOf("/XObject <<");
    const closeFontDict = xObjIdx > 0 ? resourcesBody.lastIndexOf(">>", xObjIdx) : -1;
    if (closeFontDict > 0) {
      resourcesBody = `${resourcesBody.slice(0, closeFontDict)} /Fdyn 43 0 R ${resourcesBody.slice(
        closeFontDict
      )}`;
    } else {
      resourcesBody = resourcesBody.replace(/>>\s*$/, " /Font << /Fdyn 43 0 R >> >>");
    }
    objectMap.set(4, resourcesBody);
  }

  objectMap.set(43, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  return buildPdfFromObjectMap(objectMap, meta);
}

// -----------------------------
// Public: me + list + batch + details
// -----------------------------

// GET /api/online-courses/me
router.get("/me", optionalAuth, async (req, res) => {
  if (!req.user) return res.json({ authenticated: false });
  return res.json({ authenticated: true, role: req.user.role, id: req.user.id });
});

// GET /api/online-courses/public?search=&department_id=&ids=1,2,3
router.get("/public", async (req, res) => {
  const { search, department_id, ids } = req.query;
  const idList = parseIdList(ids);

  try {
    const params = [];
    let where = "WHERE 1=1";

    if (idList.length) {
      params.push(idList);
      where += ` AND oc.online_course_id = ANY($${params.length}::int[])`;
    }

    if (department_id) {
      params.push(Number(department_id));
      where += ` AND c.department_id = $${params.length}`;
    }

    if (search) {
      params.push(`%${String(search).toLowerCase()}%`);
      where += ` AND (LOWER(c.title) LIKE $${params.length} OR LOWER(COALESCE(oc.short_description,'')) LIKE $${params.length})`;
    }

    const q = await db.query(
      `
      SELECT
        oc.online_course_id,
        oc.price,
        oc.short_description,
        oc.pass_threshold,
        oc.certificate_path,
        oc.final_exam_id,
        oc.section_id,
        c.course_id,
        c.title,
        d.department_id,
        d.name AS department_name
      FROM online_course oc
      JOIN course c ON c.course_id = oc.course_id
      JOIN department d ON d.department_id = c.department_id
      ${where}
      ORDER BY d.name, c.title
      `,
      params
    );

    res.json({ items: q.rows });
  } catch (err) {
    console.error("online courses list error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/online-courses/public/batch?ids=1,2,3
router.get("/public/batch", async (req, res) => {
  const ids = parseIdList(req.query?.ids);
  if (!ids.length) return res.json({ items: [] });

  try {
    const q = await db.query(
      `
      SELECT
        oc.online_course_id,
        oc.price,
        oc.short_description,
        c.title,
        d.name AS department_name
      FROM online_course oc
      JOIN course c ON c.course_id = oc.course_id
      JOIN department d ON d.department_id = c.department_id
      WHERE oc.online_course_id = ANY($1::int[])
      ORDER BY c.title
      `,
      [ids]
    );
    res.json({ items: q.rows });
  } catch (err) {
    console.error("batch error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/online-courses/public/:id
router.get("/public/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ message: "Invalid id" });

  try {
    const c = await db.query(
      `
      SELECT
        oc.online_course_id,
        oc.price,
        oc.short_description,
        oc.pass_threshold,
        oc.certificate_path,
        oc.final_exam_id,
        oc.section_id,
        c.course_id,
        c.title,
        c.description,
        d.department_id,
        d.name AS department_name
      FROM online_course oc
      JOIN course c ON c.course_id = oc.course_id
      JOIN department d ON d.department_id = c.department_id
      WHERE oc.online_course_id = $1
      `,
      [id]
    );
    if (!c.rows.length) return res.status(404).json({ message: "Not found" });

    const vids = await db.query(
      `
      SELECT video_id, title, video_url, display_order
      FROM online_course_video
      WHERE online_course_id = $1
      ORDER BY display_order, video_id
      `,
      [id]
    );

    res.json({ course: c.rows[0], videos: vids.rows });
  } catch (err) {
    console.error("online course details error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// -----------------------------
// Student: checkout + owned + status
// -----------------------------

// POST /api/online-courses/checkout
// body: { items: [online_course_id, ...] }
router.post("/checkout", authenticate, authorize(["student"]), async (req, res) => {
  const studentId = req.user.id;
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const ids = items.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  if (!ids.length) return res.status(400).json({ message: "Cart is empty" });

  try {
    // Load prices
    const rows = await db.query(
      `SELECT online_course_id, price FROM online_course WHERE online_course_id = ANY($1::int[])`,
      [ids]
    );
    if (!rows.rows.length) return res.status(400).json({ message: "Invalid items" });

    const byId = new Map(rows.rows.map((r) => [r.online_course_id, Number(r.price || 0)]));
    const finalIds = ids.filter((id) => byId.has(id));
    if (!finalIds.length) return res.status(400).json({ message: "Invalid items" });

    const amount = finalIds.reduce((sum, id) => sum + (byId.get(id) || 0), 0);

    const token = crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min

    await db.query("BEGIN");
    await db.query(
      `
      INSERT INTO online_course_checkout_tokens(token, student_id, amount, status, expires_at)
      VALUES ($1,$2,$3,'created',$4)
      `,
      [token, studentId, amount, expiresAt]
    );

    for (const id of finalIds) {
      await db.query(
        `
        INSERT INTO online_course_checkout_items(token, online_course_id, price)
        VALUES ($1,$2,$3)
        `,
        [token, id, byId.get(id) || 0]
      );
    }

    await db.query("COMMIT");

    res.json({
      redirect: `/gateway/payment?token=${encodeURIComponent(token)}&mode=online_courses`,
    });
  } catch (err) {
    await db.query("ROLLBACK");
    console.error("checkout error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/online-courses/owned
router.get("/owned", authenticate, authorize(["student"]), async (req, res) => {
  const studentId = req.user.id;
  try {
    const q = await db.query(
      `
      SELECT
        oc.online_course_id,
        oc.price,
        oc.short_description,
        oc.pass_threshold,
        oc.certificate_path,
        oc.final_exam_id,
        oc.section_id,
        c.title,
        d.name AS department_name
      FROM online_course oc
      JOIN course c ON c.course_id = oc.course_id
      JOIN department d ON d.department_id = c.department_id
      JOIN enrollment e ON e.section_id = oc.section_id
      WHERE e.student_id = $1
        AND e.status = 'Active'
      ORDER BY c.title
      `,
      [studentId]
    );
    res.json({ items: q.rows });
  } catch (err) {
    console.error("owned online courses error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/online-courses/:id/status
router.get("/:id/status", authenticate, authorize(["student"]), async (req, res) => {
  const studentId = req.user.id;
  const onlineCourseId = Number(req.params.id);
  if (!onlineCourseId) return res.status(400).json({ message: "Invalid id" });

  try {
    const ocQ = await db.query(
      `SELECT online_course_id, section_id, final_exam_id, pass_threshold, certificate_path FROM online_course WHERE online_course_id=$1`,
      [onlineCourseId]
    );
    if (!ocQ.rows.length) return res.status(404).json({ message: "Not found" });
    const oc = ocQ.rows[0];

    // Must own
    const own = await db.query(
      `SELECT 1 FROM enrollment WHERE student_id=$1 AND section_id=$2 AND status='Active'`,
      [studentId, oc.section_id]
    );
    if (!own.rows.length) return res.status(403).json({ message: "Forbidden" });

    if (!oc.final_exam_id) {
      return res.json({ has_exam: false });
    }

    const att = await db.query(
      `
      SELECT attempt_id, status, score, submitted_at
      FROM exam_attempt
      WHERE exam_id=$1 AND student_id=$2
      ORDER BY started_at DESC NULLS LAST, attempt_id DESC
      LIMIT 1
      `,
      [oc.final_exam_id, studentId]
    );

    const latest = att.rows[0] || null;
    const score = latest ? Number(latest.score || 0) : null;
    const passed = score !== null ? score >= Number(oc.pass_threshold || 0) : false;

    const certificate_url = passed ? `/api/online-courses/${onlineCourseId}/certificate` : null;

    const certificate_download_url =
      passed ? `/api/online-courses/${onlineCourseId}/certificate?download=1` : null;

    res.json({
        has_exam: true,
        exam_id: oc.final_exam_id,
        pass_threshold: Number(oc.pass_threshold || 0),
        attempt: latest,
        passed,

        // keep if you want (optional)
        certificate_path: passed ? oc.certificate_path : null,

        // ✅ NEW: use these in frontend
        certificate_url,
        certificate_download_url,
      });

  } catch (err) {
    console.error("status error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/online-courses/:id/certificate
// If ?download=1 -> forces download
router.get("/:id/certificate", authenticate, authorize(["student"]), async (req, res) => {
  const studentId = req.user.id;
  const onlineCourseId = Number(req.params.id);
  if (!onlineCourseId) return res.status(400).json({ message: "Invalid id" });

  try {
    const ocQ = await db.query(
      `SELECT
         oc.online_course_id,
         oc.section_id,
         oc.final_exam_id,
         oc.pass_threshold,
         oc.certificate_path,
         c.title AS course_title
       FROM online_course oc
       JOIN course c ON c.course_id = oc.course_id
       WHERE oc.online_course_id=$1`,
      [onlineCourseId]
    );
    if (!ocQ.rows.length) return res.status(404).json({ message: "Not found" });
    const oc = ocQ.rows[0];

    // Must own
    const own = await db.query(
      `SELECT 1 FROM enrollment WHERE student_id=$1 AND section_id=$2 AND status='Active'`,
      [studentId, oc.section_id]
    );
    if (!own.rows.length) return res.status(403).json({ message: "Forbidden" });

    // Must have exam + attempt + passed
    if (!oc.final_exam_id) return res.status(400).json({ message: "No exam for this course" });

    const att = await db.query(
      `
      SELECT attempt_id, score, submitted_at
      FROM exam_attempt
      WHERE exam_id=$1 AND student_id=$2
      ORDER BY started_at DESC NULLS LAST, attempt_id DESC
      LIMIT 1
      `,
      [oc.final_exam_id, studentId]
    );

    const latest = att.rows[0] || null;
    const score = latest ? Number(latest.score || 0) : null;
    const passed = score !== null ? score >= Number(oc.pass_threshold || 0) : false;

    if (!passed) return res.status(403).json({ message: "Not passed" });

    const stuQ = await db.query(
      `
      SELECT first_name, last_name, email, student_number
      FROM student
      WHERE student_id=$1
      `,
      [studentId]
    );
    const stu = stuQ.rows[0] || {};
    const fullName =
      [stu.first_name, stu.last_name].filter(Boolean).join(" ").trim() || `Student ${studentId}`;

    const certificateData = {
      studentName: fullName,
      studentEmail: stu.email || "",
      studentNumber: stu.student_number || studentId,
      courseTitle: oc.course_title || `Online Course #${onlineCourseId}`,
      score,
      passThreshold: Number(oc.pass_threshold || 0),
      issuedAt: latest?.submitted_at || new Date(),
      certificateNumber: `OC-${onlineCourseId}-S${studentId}-A${latest?.attempt_id || 0}`,
    };

    let certificatePdf = null;
    const templatePath = resolveCertificateTemplatePath(oc.certificate_path);
    if (templatePath) {
      try {
        certificatePdf = fillTemplateCertificatePdf(templatePath, certificateData);
      } catch (templateErr) {
        console.error("template certificate fill error:", templateErr);
      }
    }

    if (!certificatePdf) {
      certificatePdf = buildDynamicCertificatePdf(certificateData);
    }

    const download = String(req.query.download || "") === "1";
    const stem = safeFilename(`${fullName}_${oc.course_title || "course"}_certificate`).replace(
      /\.[^/.]+$/,
      ""
    );

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Length", String(certificatePdf.length));

    if (download) {
      res.setHeader("Content-Disposition", `attachment; filename="${stem || "certificate"}.pdf"`);
    } else {
      res.setHeader("Content-Disposition", `inline; filename="${stem || "certificate"}.pdf"`);
    }

    return res.status(200).send(certificatePdf);
  } catch (err) {
    console.error("certificate endpoint error:", err);
    return res.status(500).json({ message: "Server error" });
  }
});


// -----------------------------
// Admin: create + list + link exam
// -----------------------------

// GET /api/online-courses/admin/list
router.get("/admin/list", authenticate, async (req, res) => {
  if (!ensureAdmin(req, res)) return;
  try {
    const q = await db.query(
      `
      SELECT
        oc.online_course_id,
        oc.price,
        oc.short_description,
        oc.pass_threshold,
        oc.certificate_path,
        oc.final_exam_id,
        oc.section_id,
        c.course_id,
        c.title,
        d.department_id,
        d.name AS department_name
      FROM online_course oc
      JOIN course c ON c.course_id = oc.course_id
      JOIN department d ON d.department_id = c.department_id
      ORDER BY oc.created_at DESC
      `
    );
    res.json({ items: q.rows });
  } catch (err) {
    console.error("admin list online courses error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/online-courses/admin/create
// JSON body:
// {
//   title, short_description, department_id, price, pass_threshold,
//   videos: [{title,url,order}],
//   certificate_data_url, certificate_filename
// }
router.post("/admin/create", authenticate, async (req, res) => {
  if (!ensureAdmin(req, res)) return;

  const title = String(req.body?.title || "").trim();
  const short_description = String(req.body?.short_description || "").trim();
  const departmentId = Number(req.body?.department_id);
  const price = Number(req.body?.price || 0);
  const pass_threshold = Number(req.body?.pass_threshold || 0);

  let videos = [];
  if (Array.isArray(req.body?.videos)) {
    videos = req.body.videos;
  } else {
    // Backward compatibility if someone sends videos_json
    try {
      const parsed = JSON.parse(String(req.body?.videos_json || "[]"));
      videos = Array.isArray(parsed) ? parsed : [];
    } catch {
      videos = [];
    }
  }

  if (!title || !departmentId || !Number.isFinite(departmentId)) {
    return res.status(400).json({ message: "title and department are required" });
  }

  const certPath = saveCertificateFromDataUrl(
    req.body?.certificate_data_url || req.body?.certificate_image_base64,
    req.body?.certificate_filename || "certificate.png"
  );

  try {
    await db.query("BEGIN");

    // Create a Course record (used for naming + department category)
    const cIns = await db.query(
      `
      INSERT INTO course(title, description, credits, department_id)
      VALUES ($1,$2,$3,$4)
      RETURNING course_id
      `,
      [title, short_description || null, 0, departmentId]
    );
    const courseId = cIns.rows[0].course_id;

    // Create a dedicated section for the online course
    const semester = "ONLINE";
    const room = "ONLINE";
    const day_of_week = "Monday";
    const start_time = "09:00";
    const end_time = "10:00";
    const capacity = 100000;

    const sIns = await db.query(
      `
      INSERT INTO coursesection(course_id, capacity, room, semester, day_of_week, start_time, end_time)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      RETURNING section_id
      `,
      [courseId, capacity, room, semester, day_of_week, start_time, end_time]
    );
    const sectionId = sIns.rows[0].section_id;

    const ocIns = await db.query(
      `
      INSERT INTO online_course(course_id, section_id, price, short_description, pass_threshold, certificate_path)
      VALUES ($1,$2,$3,$4,$5,$6)
      RETURNING online_course_id
      `,
      [
        courseId,
        sectionId,
        Number.isFinite(price) ? price : 0,
        short_description || null,
        Number.isFinite(pass_threshold) ? pass_threshold : 0,
        certPath,
      ]
    );
    const onlineCourseId = ocIns.rows[0].online_course_id;

    // Videos
    for (const v of videos) {
      const vTitle = String(v?.title || "Video").trim();
      const url = String(v?.url || v?.video_url || "").trim();
      const order = Number(v?.order || v?.display_order || 1);
      if (!url) continue;
      await db.query(
        `
        INSERT INTO online_course_video(online_course_id, title, video_url, display_order)
        VALUES ($1,$2,$3,$4)
        `,
        [onlineCourseId, vTitle || "Video", url, Number.isFinite(order) ? order : 1]
      );
    }

    await db.query("COMMIT");
    res.status(201).json({ online_course_id: onlineCourseId, course_id: courseId, section_id: sectionId });
  } catch (err) {
    await db.query("ROLLBACK");
    console.error("admin create online course error:", err);
    res.status(500).json({ message: "Server error", details: err.message });
  }
});

// POST /api/online-courses/admin/link-exam
// body: { online_course_id, exam_id }
router.post("/admin/link-exam", authenticate, async (req, res) => {
  if (!ensureAdmin(req, res)) return;
  const online_course_id = Number(req.body?.online_course_id);
  const exam_id = Number(req.body?.exam_id);
  if (!online_course_id || !exam_id) {
    return res.status(400).json({ message: "online_course_id and exam_id required" });
  }
  try {
    // Validate exam belongs to that online course section
    const q = await db.query(
      `
      SELECT oc.section_id, e.exam_id
      FROM online_course oc
      JOIN exam e ON e.section_id = oc.section_id
      WHERE oc.online_course_id = $1 AND e.exam_id = $2
      `,
      [online_course_id, exam_id]
    );
    if (!q.rows.length) {
      return res.status(400).json({ message: "Exam does not belong to this online course section" });
    }
    await db.query(`UPDATE online_course SET final_exam_id = $1 WHERE online_course_id = $2`, [exam_id, online_course_id]);
    res.json({ success: true });
  } catch (err) {
    console.error("link exam error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
