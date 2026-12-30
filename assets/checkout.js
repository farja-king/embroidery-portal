// Send the cart as a quote request. Nothing is paid here. Prices shown are an estimate; the portal works out the same sums.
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

const SETUP_FEE = 15, POSTAGE = 7.99;
const isLeavers = (i) => String(i.title || "").startsWith("Leavers");
const cart = getCart();
const items = cart.filter((i) => !isLeavers(i));
const leavers = cart.filter(isLeavers);
let logoFile = null, logoUrl = "";
const delivery = () => document.querySelector("input[name=delivery]:checked").value;
const ownDesign = (i) => (i.pendingImage && i.pendingImage.name) || i.imageUrl || "";

function sums() {
  const garments = items.reduce((s, i) => s + i.price * (i.qty || 1), 0);
  const keys = items.map((i) => ownDesign(i) || (logoFile ? logoFile.name : "your logo")).map((v) => String(v).toLowerCase());
  const logos = $("have-logo").checked ? 0 : new Set(keys).size;
  const postage = delivery() === "post" ? POSTAGE : 0;
  $("s-garments").textContent = money(garments);
  $("s-setup-label").textContent = logos > 1 ? `New logo setup (${logos} logos)` : "New logo setup";
  $("s-setup").textContent = money(logos * SETUP_FEE);
  $("s-postage").textContent = money(postage);
  $("s-total").textContent = money(garments + logos * SETUP_FEE + postage);
}

function select(label, key, item, options) {
  const s = make("select", {}, ...options.map((o) => make("option", { value: o, textContent: o })));
  s.value = item[key] || options[0];
  item[key] = s.value;
  s.addEventListener("change", () => { item[key] = s.value; keep(); });
  return make("label", { className: "f" }, make("span", { textContent: label }), s);
}
const keep = () => saveCart([...items, ...leavers]);

function lines() {
  $("lines").replaceChildren(...items.map((i) => make("div", { className: "box" },
    make("div", { className: "row" }, make("strong", { textContent: `${i.qty || 1} × ${i.title} (${i.styleCode})` }), make("span", { textContent: money(i.price * (i.qty || 1)) })),
    make("div", { className: "small", textContent: [`Colour: ${i.colourName}`, `Size: ${i.size}`, ownDesign(i) && i.pendingImage ? `Design: ${i.pendingImage.name}` : ""].filter(Boolean).join(" · ") }),
    make("div", { className: "grid" },
      select("Embroidery or print", "finish", i, ["Not sure", "Embroidery", "Print"]),
      select("Position", "position", i, ["Left chest", "Right chest", "Front", "Back", "Sleeve", "Not sure"])))));
}

const required = ["name", "email", "phone", "address_1", "city", "postcode"];
const labels = { name: "name", email: "email", phone: "phone number", address_1: "address", city: "town or city", postcode: "postcode" };
const needLogo = () => !$("have-logo").checked && !logoFile && items.some((i) => !ownDesign(i));

function problems() {
  const bad = required.filter((id) => {
    const v = $(id).value.trim();
    return !v || (id === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) || (id === "phone" && v.replace(/\D/g, "").length < 10);
  });
  required.forEach((id) => $(id).classList.toggle("missing", bad.includes(id)));
  $("logo").classList.toggle("missing", needLogo());
  const names = bad.map((id) => labels[id]);
  if (needLogo()) names.unshift("your logo (or tick that we have it)");
  $("error").hidden = !names.length;
  $("error").textContent = names.length ? "Not sent. Please check: " + names.join(", ") + "." : "";
  if (names.length) (needLogo() ? $("logo") : $(bad[0])).focus();
  return names.length > 0;
}

async function uploadDesigns() {
  for (const i of items) {
    if (!i.pendingImage) continue;
    const file = await getPendingFile(i.pendingImage.id);
    if (!file) { delete i.pendingImage; continue; }
    i.imageName = i.pendingImage.name;
    i.imageUrl = await uploadFileToCloudinary(file, i.pendingImage.folder, i.pendingImage.resourceType);
    await deletePendingFile(i.pendingImage.id);
    delete i.pendingImage;
    keep();
  }
  if (logoFile && !logoUrl) logoUrl = await uploadFileToCloudinary(logoFile, "website-requests", "image");
}

async function send(event) {
  event.preventDefault();
  if (problems()) return;
  const button = $("send");
  button.disabled = true;
  button.textContent = "Sending…";
  try {
    await uploadDesigns();
    if (!$("have-logo").checked && items.some((i) => !i.imageUrl && !logoUrl)) { lines(); throw new Error("Please choose your logo again."); }
    const body = { action: "request", delivery: delivery(), have_logo: $("have-logo").checked, website: $("website").value,
      items: items.map((i) => ({ title: i.title, code: i.styleCode, colour: i.colourName, size: i.size, qty: i.qty || 1, price: i.price, finish: i.finish, position: i.position,
        logo_url: i.imageUrl || logoUrl, logo_name: i.imageUrl ? i.imageName || "design" : logoFile ? logoFile.name : "" })) };
    [...required, "address_2", "needed_by", "notes"].forEach((id) => { body[id] = $(id).value.trim(); });
    const done = await shopApi(body);
    saveCart(leavers);
    $("form").hidden = true;
    $("done-ref").textContent = done.ref ? "(" + done.ref + ")" : "";
    $("done").hidden = false;
    window.scrollTo(0, 0);
  } catch (e) {
    $("error").textContent = e.message;
    $("error").hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Send for quote";
  }
}

updateCartBadge();
$("leavers-note").hidden = !leavers.length;
if (!items.length) { $("empty").hidden = false; if (leavers.length) $("empty").textContent = "Leavers items have a 10 item minimum, so send those from your cart on WhatsApp."; return; }
$("form").hidden = false;
lines();
sums();
$("form").addEventListener("submit", send);
$("form").addEventListener("change", (e) => {
  if (e.target.id === "logo") {
    const f = e.target.files[0];
    if (f && (!/\.(jpe?g|png|pdf)$/i.test(f.name) || f.size > 15000000)) { e.target.value = ""; logoFile = null; $("error").textContent = "Please use a JPG, PNG or PDF under 15MB."; $("error").hidden = false; }
    else logoFile = f || null;
    logoUrl = "";
  }
  e.target.classList.remove("missing");
  sums();
});
})();
