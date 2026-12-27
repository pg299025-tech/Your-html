import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// Fill in your publishable/anon key (never service_role).
const SUPABASE_URL = "https://phmjgvwypjesqjkvfbfu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_d0lYJkxF-6cCxjEYctAD1g_qsSTE6P4";
export const RECORDS_KEY = "cartridge_records_v1";

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.startsWith("YOUR_")
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

export function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

export function safeIconUrl(url) {
  return /^https:\/\//i.test(url || "") ? url : "";
}

export function iconHtml(game) {
  const safe = safeIconUrl(game?.icon_url);
  if (safe) return `<img src="${escapeHtml(safe)}" alt="" />`;
  return escapeHtml((game?.title || "?").slice(0, 2).toUpperCase());
}

export function storagePathFromUrl(url, bucket) {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = (url || "").indexOf(marker);
  return idx >= 0 ? url.slice(idx + marker.length).split("?")[0] : null;
}

export function loadRecords() {
  try { return JSON.parse(localStorage.getItem(RECORDS_KEY) || "{}"); } catch (_) { return {}; }
}

export function saveRecord(id, score) {
  const rec = loadRecords();
  if (score > (rec[id] ?? 0)) {
    rec[id] = score;
    localStorage.setItem(RECORDS_KEY, JSON.stringify(rec));
  }
  return rec[id] ?? 0;
}

export function isGameOwner(user, game) {
  return Boolean(user && game && game.owner_id && game.owner_id === user.id);
}

export function goBack(fallback = "./index.html") {
  if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) {
    window.history.back();
  } else {
    window.location.href = fallback;
  }
}

export async function getSessionUser() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.user || null;
}

export function ensureAuthModal() {
  let modal = document.getElementById("cf-auth-modal");
  if (modal) return modal;

  modal = document.createElement("div");
  modal.id = "cf-auth-modal";
  modal.className = "modal-bg";
  modal.innerHTML = `
    <div class="panel narrow">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="color:#f3dfb0;">ACCOUNT REQUIRED</strong>
        <button id="cf-a-close" type="button">CLOSE</button>
      </div>
      <div id="cf-a-status" class="status-note">Sign in or create an account to create and manage games.</div>
      <label>EMAIL <input id="cf-a-email" type="email" autocomplete="email" placeholder="you@example.com" /></label>
      <label>PASSWORD <input id="cf-a-pass" type="password" autocomplete="current-password" placeholder="Min 6 characters" /></label>
      <div class="row">
        <button id="cf-a-signin" class="primary" type="button">SIGN IN</button>
        <button id="cf-a-signup" type="button">CREATE ACCOUNT</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  let onSuccessCallback = null;
  const close = () => {
    modal.classList.remove("open");
    onSuccessCallback = null;
  };

  modal.openFor = (onSuccess, message) => {
    onSuccessCallback = onSuccess || null;
    document.getElementById("cf-a-status").textContent =
      message || "Sign in or create an account to create and manage games.";
    modal.classList.add("open");
  };

  modal.querySelector("#cf-a-close").onclick = close;

  modal.querySelector("#cf-a-signin").onclick = async () => {
    if (!supabase) return;
    const email = modal.querySelector("#cf-a-email").value.trim();
    const password = modal.querySelector("#cf-a-pass").value;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      modal.querySelector("#cf-a-status").textContent = error.message;
      return;
    }
    const cb = onSuccessCallback;
    close();
    if (cb) cb(await getSessionUser());
  };

  modal.querySelector("#cf-a-signup").onclick = async () => {
    if (!supabase) return;
    const email = modal.querySelector("#cf-a-email").value.trim();
    const password = modal.querySelector("#cf-a-pass").value;
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) {
      modal.querySelector("#cf-a-status").textContent = error.message;
      return;
    }
    const user = await getSessionUser();
    if (user) {
      const cb = onSuccessCallback;
      close();
      if (cb) cb(user);
    } else {
      modal.querySelector("#cf-a-status").textContent =
        "Account created. Check email confirmation settings or sign in.";
    }
  };

  return modal;
}

export async function requireAuth(onAuthenticated, message) {
  const user = await getSessionUser();
  if (user) {
    if (onAuthenticated) onAuthenticated(user);
    return user;
  }
  const modal = ensureAuthModal();
  modal.openFor(onAuthenticated, message);
  return null;
}

export async function mountChrome({ title = "CARTRIDGE FORGE", showBack = true, onAuthChange = null } = {}) {
  const authModal = ensureAuthModal();
  let user = await getSessionUser();

  const backBtn = document.getElementById("nav-back");
  const homeBtn = document.getElementById("nav-home");
  const profileLink = document.getElementById("nav-profile");
  const plusBtn = document.getElementById("nav-plus");
  const authBtn = document.getElementById("nav-auth");
  const titleEl = document.getElementById("nav-title");

  if (titleEl) titleEl.textContent = title;
  if (backBtn) {
    backBtn.classList.toggle("hidden", !showBack);
    backBtn.onclick = () => goBack("./index.html");
  }
  if (homeBtn) homeBtn.onclick = () => { window.location.href = "./index.html"; };
  if (profileLink) {
    profileLink.onclick = async (e) => {
      e.preventDefault();
      const u = await getSessionUser();
      if (!u) {
        authModal.openFor(() => { window.location.href = "./profile.html"; }, "Sign in to open your Profile Dashboard.");
        return;
      }
      window.location.href = "./profile.html";
    };
  }
  if (plusBtn) {
    plusBtn.onclick = () => requireAuth(() => { window.location.href = "./studio.html"; });
  }

  const syncAuthBtn = () => {
    if (!authBtn) return;
    authBtn.textContent = user ? "SIGN OUT" : "SIGN IN";
  };
  syncAuthBtn();

  if (authBtn) {
    authBtn.onclick = async () => {
      if (!supabase) return;
      if (user) {
        await supabase.auth.signOut();
      } else {
        authModal.openFor();
      }
    };
  }

  if (supabase) {
    supabase.auth.onAuthStateChange((_event, session) => {
      user = session?.user || null;
      syncAuthBtn();
      if (onAuthChange) onAuthChange(user);
    });
  }

  return user;
}
