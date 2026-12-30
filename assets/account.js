// A customer's requests, quotes and orders. Sign-in is by emailed link; the session is kept in this browser for 30 days.
(() => {
const PORTAL = ["localhost", "127.0.0.1"].includes(location.hostname) ? "http://localhost:8795" : "https://portal.embroidery.click";
const $ = (id) => document.getElementById(id);
const money = (n) => "£" + Number(n || 0).toFixed(2);
const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
async function shopApi(body) {
  let res, data;
  try {
    res = await fetch(PORTAL + "/api/web-shop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    data = await res.json();
  } catch (e) { throw new Error("We couldn't reach the server. Check your connection and try again."); }
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Please try again."), { status: res.status });
  return data;
}

const KEY = "embroideryClickSession";
const date = (s) => new Date(String(s).replace(" ", "T") + "Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const say = (t) => { $("message").textContent = t; $("message").hidden = !t; };
const link = (text, href, cls) => (href ? make("a", { textContent: text, href, className: cls || "", target: "_blank", rel: "noopener" }) : null);
const box = (...kids) => make("div", { className: "box" }, ...kids);
const row = (a, b) => make("div", { className: "row" }, make("strong", { textContent: a }), make("span", { textContent: b }));

function signedOut() {
  localStorage.removeItem(KEY);
  $("mine").hidden = true;
  $("signin").hidden = false;
}

function show(data) {
  $("signin").hidden = true;
  $("mine").hidden = false;
  $("who").textContent = `Signed in as ${data.customer.name} (${data.customer.email})`;
  const waiting = data.requests.map((r) => box(row(r.closed ? `Request ${r.ref} closed` : `Request ${r.ref}: we're checking it`, date(r.date)),
    ...r.items.map((t) => make("div", { textContent: t })), make("div", { className: "small", textContent: `Estimate ${money(r.total)}` })));
  const orders = data.orders.map((o) => {
    const quote = o.type === "quote";
    const state = quote ? (o.status === "approved" ? "Approved" : o.status === "declined" ? "Declined" : "Ready for you to approve") : o.paid ? "Paid" : "Waiting for payment";
    return box(row(`${quote ? "Quote" : "Invoice"} ${o.number}: ${state}`, money(o.total)),
      make("div", { className: "small", textContent: date(o.date) }),
      make("div", {}, link("Approve quote", o.approve_url, "btn"), link("Pay by card", o.pay_url, "btn"), link("Download PDF", o.pdf_url)));
  });
  $("list").replaceChildren(...waiting, ...orders);
  if (!waiting.length && !orders.length) $("list").append(box(make("span", { textContent: "Nothing here yet." })));
}

async function load() {
  const session = localStorage.getItem(KEY);
  if (!session) return signedOut();
  try { show(await shopApi({ action: "account", session })); }
  catch (e) { say(e.message); if (e.status === 401) signedOut(); }
}

async function start() {
  updateCartBadge();
  const token = new URLSearchParams(location.hash.slice(1)).get("login");
  if (token) {
    history.replaceState(null, "", location.pathname);
    try { localStorage.setItem(KEY, (await shopApi({ action: "verify", token })).session); }
    catch (e) { say(e.message); }
  }
  await load();
}

$("signout").addEventListener("click", () => { signedOut(); say(""); });
$("signin").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("email").value.trim();
  try {
    await shopApi({ action: "login", email });
    say(`If we have ${email} on file, a sign-in link is on its way. It works once and lasts 15 minutes.`);
  } catch (e) { say(e.message); }
});
window.addEventListener("hashchange", () => { if (location.hash.startsWith("#login=")) start(); });
start();
})();
