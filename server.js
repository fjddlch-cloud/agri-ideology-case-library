const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const STATE_FILE = path.join(DATA_DIR, "platform-state.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";
const sessions = new Map();

fs.mkdirSync(DATA_DIR, { recursive: true });
ensureUsers();
ensureState();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/login" && req.method === "GET") return sendHtml(res, loginPage());
    if (url.pathname === "/login" && req.method === "POST") return handleLogin(req, res);
    if (url.pathname === "/logout") return handleLogout(req, res);
    if (url.pathname === "/api/me") return requireUser(req, res, user => sendJson(res, { user: publicUser(user) }));
    if (url.pathname === "/api/state" && req.method === "GET") return requireUser(req, res, () => sendJson(res, readJson(STATE_FILE, defaultState())));
    if (url.pathname === "/api/state" && req.method === "POST") return requireUser(req, res, () => handleSaveState(req, res));
    if (url.pathname === "/" || url.pathname === "/index.html") return requireUser(req, res, () => sendFile(res, path.join(ROOT, "index.html"), "text/html; charset=utf-8"));
    return notFound(res);
  } catch (error) {
    console.error(error);
    sendText(res, 500, "服务器内部错误");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`课程思政案例库平台已启动：http://localhost:${PORT}`);
  console.log("默认账号：admin  默认密码：admin123");
  console.log(`数据目录：${DATA_DIR}`);
});

function handleLogin(req, res) {
  readBody(req).then(body => {
    const params = new URLSearchParams(body);
    const username = String(params.get("username") || "").trim();
    const password = String(params.get("password") || "");
    const users = readJson(USERS_FILE, { users: [] }).users;
    const user = users.find(item => item.username === username);
    if (!user || !verifyPassword(password, user.password)) {
      return sendHtml(res, loginPage("账号或密码不正确"));
    }
    const sid = crypto.randomBytes(24).toString("hex");
    sessions.set(sid, { username: user.username, name: user.name, role: user.role, createdAt: Date.now() });
    res.writeHead(302, {
      "Set-Cookie": `sid=${sid}; HttpOnly; SameSite=Lax; Path=/${secureCookie(req)}`,
      "Location": "/"
    });
    res.end();
  });
}

function handleLogout(req, res) {
  const sid = getCookie(req, "sid");
  if (sid) sessions.delete(sid);
  res.writeHead(302, {
    "Set-Cookie": "sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
    "Location": "/login"
  });
  res.end();
}

function handleSaveState(req, res) {
  readBody(req).then(body => {
    const payload = JSON.parse(body || "{}");
    if (payload.form) payload.form.apiKey = "";
    payload.updatedAt = new Date().toISOString();
    writeJsonAtomic(STATE_FILE, payload);
    sendJson(res, { ok: true, updatedAt: payload.updatedAt });
  }).catch(error => {
    console.error(error);
    sendText(res, 400, "保存数据失败");
  });
}

function requireUser(req, res, next) {
  const sid = getCookie(req, "sid");
  const user = sid ? sessions.get(sid) : null;
  if (!user) {
    if (req.url.startsWith("/api/")) return sendJson(res, { error: "unauthorized" }, 401);
    res.writeHead(302, { Location: "/login" });
    return res.end();
  }
  return next(user);
}

function loginPage(error = "") {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>团队登录 - 农林课程思政案例库</title>
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#f5f7f4; font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif; color:#17231c; }
    main { width:min(420px, calc(100vw - 32px)); background:#fff; border:1px solid #d8e0da; border-radius:8px; box-shadow:0 18px 45px rgba(24,55,38,.12); padding:28px; }
    h1 { margin:0 0 8px; font-size:24px; }
    p { margin:0 0 20px; color:#5f6f66; line-height:1.6; }
    label { display:grid; gap:7px; margin-bottom:14px; font-weight:700; font-size:13px; }
    input { border:1px solid #d8e0da; border-radius:7px; padding:11px; font:inherit; }
    button { width:100%; border:0; border-radius:7px; padding:12px; background:#28744a; color:white; font-weight:800; cursor:pointer; }
    .error { background:#fff1f1; color:#a23b3b; border-left:4px solid #a23b3b; padding:10px; border-radius:6px; margin-bottom:14px; }
    .hint { margin-top:14px; font-size:13px; color:#5f6f66; }
  </style>
</head>
<body>
  <main>
    <h1>农林课程思政案例库</h1>
    <p>团队成员登录后，可共同积累知识点、思政元素、官方来源和案例库。</p>
    ${error ? `<div class="error">${escapeHtmlServer(error)}</div>` : ""}
    <form method="post" action="/login">
      <label>账号<input name="username" autocomplete="username" required></label>
      <label>密码<input name="password" type="password" autocomplete="current-password" required></label>
      <button type="submit">登录平台</button>
    </form>
    <div class="hint">初始账号：admin / admin123。正式使用前请修改 data/users.json。</div>
  </main>
</body>
</html>`;
}

function ensureUsers() {
  if (fs.existsSync(USERS_FILE)) return;
  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD || "admin123";
  const name = process.env.ADMIN_NAME || "管理员";
  writeJsonAtomic(USERS_FILE, {
    users: [
      {
        username,
        name,
        role: "admin",
        password: hashPassword(password)
      }
    ]
  });
}

function ensureState() {
  if (!fs.existsSync(STATE_FILE)) writeJsonAtomic(STATE_FILE, defaultState());
}

function defaultState() {
  return {
    form: {},
    elements: [],
    cases: [],
    reviews: [],
    sources: [],
    elementLibrary: [],
    library: [],
    updatedAt: new Date().toISOString()
  };
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
  return `pbkdf2:${salt}:${hash}`;
}

function verifyPassword(password, encoded) {
  const [method, salt, expected] = String(encoded || "").split(":");
  if (method !== "pbkdf2" || !salt || !expected) return false;
  const actual = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
  return crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function publicUser(user) {
  return { username: user.username, name: user.name, role: user.role };
}

function getCookie(req, name) {
  const cookies = String(req.headers.cookie || "").split(";").map(item => item.trim());
  const found = cookies.find(item => item.startsWith(`${name}=`));
  return found ? decodeURIComponent(found.slice(name.length + 1)) : "";
}

function secureCookie(req) {
  const proto = req.headers["x-forwarded-proto"];
  return proto === "https" ? "; Secure" : "";
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 8 * 1024 * 1024) {
        req.destroy();
        reject(new Error("request too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function sendFile(res, file, type) {
  res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
}

function sendHtml(res, html) {
  sendText(res, 200, html, "text/html; charset=utf-8");
}

function sendJson(res, data, status = 200) {
  sendText(res, status, JSON.stringify(data), "application/json; charset=utf-8");
}

function sendText(res, status, text, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type });
  res.end(text);
}

function notFound(res) {
  sendText(res, 404, "Not found");
}

function escapeHtmlServer(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}
