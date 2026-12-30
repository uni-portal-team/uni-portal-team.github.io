(() => {
  const API = "/api/chat";
  const STORAGE_VISITOR = "sms_chat_visitor_id";
  const POLL_MS = 5000;

  function uuidv4() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    const buf = new Uint8Array(16);
    window.crypto.getRandomValues(buf);
    buf[6] = (buf[6] & 0x0f) | 0x40;
    buf[8] = (buf[8] & 0x3f) | 0x80;
    const hex = [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
      12,
      16
    )}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  let visitorId = localStorage.getItem(STORAGE_VISITOR);
  if (!visitorId) {
    visitorId = uuidv4();
    localStorage.setItem(STORAGE_VISITOR, visitorId);
  }

  let useAccountChat = false;

  async function tryIdentify() {
    try {
      const res = await fetch(`${API}/identify`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId }),
      });

      // If logged in, this will be 200 and we’ll switch to account-based chat
      useAccountChat = res.ok;
    } catch {
      useAccountChat = false;
    }
  }

  let pollTimer = null;

  // Build UI
  const fab = document.createElement("button");
  fab.className = "chat-fab";
  fab.title = "Chat with Admin";
  fab.innerHTML = `
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M21 12c0 4.418-4.03 8-9 8a10.5 10.5 0 0 1-2.56-.31L3 21l1.52-4.02A7.64 7.64 0 0 1 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8Z" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  const popup = document.createElement("div");
  popup.className = "chat-popup";
  popup.innerHTML = `
    <div class="chat-header">
      <div>Chat with Admin</div>
      <button type="button" aria-label="Close chat">✕</button>
    </div>
    <div class="chat-messages" id="chatMessages"></div>
    <div class="chat-input">
      <input id="chatInput" type="text" placeholder="Type a message..." />
      <button id="chatSend" type="button">Send</button>
    </div>
  `;

  document.body.appendChild(fab);
  document.body.appendChild(popup);

  const closeBtn = popup.querySelector(".chat-header button");
  const messagesEl = popup.querySelector("#chatMessages");
  const inputEl = popup.querySelector("#chatInput");
  const sendBtn = popup.querySelector("#chatSend");

  function escapeHtml(s) {
    return s.replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        }[c])
    );
  }

  function renderMessages(messages) {
    messagesEl.innerHTML = "";
    for (const m of messages) {
      const row = document.createElement("div");
      row.className = `chat-msg ${m.sender_type}`;
      row.innerHTML = `<div class="chat-bubble">${escapeHtml(m.message)}</div>`;
      messagesEl.appendChild(row);
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function loadHistory() {
    if (useAccountChat) {
      const res = await fetch(`${API}/me/history`, { credentials: "include" });
      if (res.status === 401) {
        useAccountChat = false; // fallback
        return loadHistory();
      }
      const data = await res.json();
      renderMessages(data.messages || []);
      return;
    }

    const res = await fetch(`${API}/history/${visitorId}`, {
      credentials: "include",
    });
    const data = await res.json();
    renderMessages(data.messages || []);
  }

  async function sendMessage() {
    const text = inputEl.value.trim();
    if (!text) return;

    inputEl.value = "";

    if (useAccountChat) {
      const res = await fetch(`${API}/me/message`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, visitorId }),
      });

      if (res.status === 401) {
        useAccountChat = false; // fallback
      }

      await loadHistory();
      return;
    }

    await fetch(`${API}/message`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitorId, message: text }),
    });

    await loadHistory();
  }

  async function openChat() {
    popup.classList.add("open");
    await tryIdentify(); // <-- this links/merges if user is logged in
    await loadHistory();
    pollTimer = setInterval(loadHistory, POLL_MS);
    setTimeout(() => inputEl.focus(), 0);
  }

  function closeChat() {
    popup.classList.remove("open");
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  fab.addEventListener("click", async () => {
    if (popup.classList.contains("open")) closeChat();
    else await openChat();
  });

  closeBtn.addEventListener("click", closeChat);
  sendBtn.addEventListener("click", sendMessage);

  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendMessage();
  });
})();
