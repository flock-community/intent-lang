// The wireframe viewer (`intent wireframe`): draws a spec's screens as rough boxes and plays its
// examples. It is given the document compiler/wireframe.ts makes and draws only that: a value the
// spec states is text, a value the app computes is a hatched placeholder with its sentence.
// Plain JavaScript without imports: the page holds this file as it is.

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const hole = (says, short) => `<span class="hole" title="${esc(says)}">${esc(short ?? says)}</span>`;
const partsHtml = (parts) => parts.map((p) => (typeof p === "string" ? esc(p) : hole(p.hole))).join("");

/** One element at an address, with what is known about it. `opt.next`: the address the next step is taken on. */
function draw(n, prefix, facts, opt) {
  const addr = n.name ? prefix + n.name : "";
  const f = (addr && facts[addr]) || undefined;
  if (f?.hidden) return "";
  const cls = [`el-${n.kind}`, n.as ? `as-${n.as}` : "", f ? `age-${f.age}` : "", n.when && f?.hidden !== false ? "maybe" : "", addr && addr === opt.next ? "next" : "", n.id === opt.pick ? "picked" : ""].filter(Boolean).join(" ");
  const tip = [n.when ? `shown when ${n.when}` : "", n.enabledWhen ? `enabled when ${n.enabledWhen}` : ""].filter(Boolean).join("; ");
  const at = `class="${cls}" data-id="${n.id}"${n.name ? ` data-el="${esc(n.name)}" data-addr="${esc(addr)}"` : ""}${n.component ? ` data-component="${esc(n.component)}"` : ""}${tip ? ` title="${esc(tip)}"` : ""}`;
  const notes = (f?.note ? `<span class="note">${esc(f.note)}</span>` : "") + (f?.tone ? `<span class="note">tone ${esc(f.tone)}</span>` : "");
  const value = () => (f?.v !== undefined ? esc(f.v) : n.parts ? partsHtml(n.parts) : hole(n.says ?? `@${n.name}`, n.name));
  switch (n.kind) {
    case "heading":
      return `<h3 ${at}>${esc(n.label ?? "")}</h3>`;
    case "text":
      return `<p ${at}>${value()}${notes}</p>`;
    case "field": {
      const search = n.as === "search";
      const shown = f?.v ? esc(f.v) : search ? `<span class="ph">${esc(n.label ?? "")}</span>` : "";
      return `<div ${at}>${n.label && !search ? `<span class="label">${esc(n.label)}</span>` : ""}<div class="box">${shown}</div>${notes}</div>`;
    }
    case "button": {
      const label = f?.v !== undefined ? esc(f.v) : n.parts ? partsHtml(n.parts) : esc(n.label ?? n.name);
      return `<button type="button" ${at.replace(`class="${cls}"`, `class="${cls}${f?.enabled === false ? " off" : ""}"`)}>${label}${n.enabledWhen && f?.enabled === undefined ? " <small>?</small>" : ""}${notes}</button>`;
    }
    case "checkbox":
      return `<div ${at}><span class="mark${f?.checked === undefined ? " open" : ""}"${f?.checked === undefined ? ` title="@${esc(n.name)}"` : ""}>${f?.checked ? "✓" : ""}</span>${n.label ? `<span>${esc(n.label)}</span>` : ""}${notes}</div>`;
    case "progress":
      return `<div ${at}><div class="fill" style="width:${Math.max(0, Math.min(100, Number(f?.v) || 0))}%"></div></div>`;
    case "select": {
      const label = n.label ? `<span class="label">${esc(n.label)}</span>` : "";
      const chosen = n.options?.find((o) => o.value === f?.v || o.label === f?.v);
      if (n.options && ["tabs", "chips", "segmented", "nav", "radio"].includes(n.as))
        return `<div ${at}>${label}${n.options.map((o) => `<span class="opt${o === chosen ? " on" : ""}" data-option="${esc(o.value)}">${esc(o.label)}</span>`).join("")}${notes}</div>`;
      const shown = chosen ? esc(chosen.label) : f?.v !== undefined ? esc(f.v) : hole(n.optionsFrom ? `one of ${n.optionsFrom}` : `@${n.name}`, n.name);
      return `<div ${at}>${label}<span class="box"><span>${shown}</span><span>▾</span></span>${notes}</div>`;
    }
    case "section": {
      const tag = `<span class="tag">${esc([n.name, n.component ?? n.as].filter(Boolean).join(" · "))}</span>`;
      return `<section ${at}>${tag}${n.label ? `<h4>${esc(n.label)}</h4>` : ""}${(n.children ?? []).map((c) => draw(c, prefix, facts, opt)).join("")}</section>`;
    }
    case "list": {
      // Rows the spec knows of; without any, two sample rows stand for "some rows".
      const keys = f?.keys ?? ["?", "?"];
      const sample = !f?.keys;
      const kids = n.children ?? [];
      const rowNote = (k) => (k.startsWith("~") ? `<span class="rowkey">the row with “${esc(k.slice(1))}”</span>` : "");
      const says = sample ? `<div class="rowsnote">rows: ${hole(n.says ?? `@${n.name}`)}</div>` : f.rowsNote ? `<div class="rowsnote">${esc(f.rowsNote)}</div>` : keys.length ? "" : `<div class="norows">no rows</div>`;
      if (n.as === "table") {
        const head = `<tr>${kids.map((c) => `<th>${esc(c.kind === "button" ? "" : (c.label ?? c.name))}</th>`).join("")}</tr>`;
        const rows = keys.map((k, i) => `<tr class="row${sample ? " sample" : ""}" data-row="${esc(k)}">${kids.map((c, j) => `<td>${draw(c, `${addr}#${sample ? `?${i}` : k}/`, facts, opt)}${j === 0 ? rowNote(k) : ""}</td>`).join("")}</tr>`);
        return `<table ${at}><thead>${head}</thead><tbody>${rows.join("")}</tbody>${says ? `<tfoot><tr><td colspan="${kids.length}">${says}</td></tr></tfoot>` : ""}</table>`;
      }
      const rows = keys.map((k, i) => `<div class="row${sample ? " sample" : ""}" data-row="${esc(k)}">${kids.map((c) => draw(c, `${addr}#${sample ? `?${i}` : k}/`, facts, opt)).join("")}${rowNote(k)}</div>`);
      return `<div ${at}>${rows.join("")}${says}</div>`;
    }
  }
  return "";
}

/** A screen in its window. */
export function drawScreen(screen, facts, opt = {}) {
  const shell = screen.nodes.some((n) => n.as === "sidebar");
  const path = opt.path ?? screen.path ?? "";
  return `<div class="frame" data-screen="${esc(screen.name)}"><div class="chrome"><span class="dots">○○○</span><span class="addr">${esc(path)}</span>${screen.name ? `<span>${esc(screen.name)}</span>` : ""}</div><div class="screen${shell ? " shell" : ""}">${screen.nodes.map((n) => draw(n, "", facts, opt)).join("")}</div></div>`;
}

const source = (s, label) => `<p class="at">${label ? `${esc(label)} · ` : ""}${esc(s.file)}:${s.line}</p><pre>${esc(s.text)}</pre>`;

/** What the spec says about the element pointed at. */
function inspector(doc, st, facts) {
  const find = (ns) => ns.reduce((hit, n) => hit ?? (n.id === st.pick ? n : find(n.children ?? [])), undefined);
  const n = st.pick === null ? undefined : doc.screens.reduce((hit, s) => hit ?? find(s.nodes), undefined);
  if (!n) return `<h3>Spec</h3><p class="at">Click any box to see the spec lines behind it.</p>`;
  const f = st.addr ? facts[st.addr] : undefined;
  const known = f && { start: "from the state's default", seen: "a see of this step", did: "done by this step", before: "last known before this step" }[f.age];
  return [
    `<h3>Spec: ${esc(n.kind)}${n.name ? ` ${esc(n.name)}` : ""}</h3>`,
    source(n.spec),
    n.says ? `<p><b>shows</b> ${esc(n.says)}</p>` : "",
    ...(n.parts ?? []).filter((p) => typeof p !== "string").map((p) => `<p><b>computes</b> ${esc(p.hole)}</p>`),
    n.when ? `<p><b>shown when</b> ${esc(n.when)}</p>` : "",
    n.enabledWhen ? `<p><b>enabled when</b> ${esc(n.enabledWhen)}</p>` : "",
    n.optionsFrom ? `<p><b>options</b> ${esc(n.optionsFrom)}</p>` : "",
    n.tones ? `<p><b>tone</b> ${esc(n.tones.join("; "))}</p>` : "",
    n.look ? `<p><b>look</b> ${esc(n.look)}</p>` : "",
    n.component || n.as ? `<p><b>shown as</b> ${esc([n.component, n.as].filter(Boolean).join(", a "))}</p>` : "",
    known ? `<p><b>known here</b> ${esc(known)}</p>` : "",
    ...(n.handlers ?? []).map((h) => source(h, `on ${h.on}`)),
  ].join("");
}

const LEGEND = `<h3>Legend</h3><div class="legend">
<div><span class="sw">Abc</span>stated by the spec (a label, a default, a seed row)</div>
<div><span class="sw"><span class="hole">abc</span></span>computed by the app: its sentence is in the tooltip</div>
<div><span class="sw" style="outline:1.5px dashed #888">Abc</span>shown only when its condition holds</div>
<div><span class="sw" style="box-shadow:0 2px 0 #2a8">Abc</span>promised by a see of this step, or done by it</div>
<div><span class="sw" style="color:#999">Abc</span>last known before this step</div>
<div><span class="sw" style="outline:3px solid #e60">Abc</span>the next step: click it</div>
</div>`;

/** The whole page for a state: every screen, or one example at one moment. */
export function page(doc, st) {
  const top = `<header class="top"><b>${esc(doc.app)}</b><span class="purpose">${esc(doc.purpose.join(" "))}</span><span class="file">wireframe of ${esc(doc.file)}</span></header>`;
  const ex = doc.examples[st.ex];
  if (!ex) {
    const list = doc.examples.map((e, i) => `<button type="button" class="pick" data-ex="${i}">▶ ${esc(e.name)} <small>${e.moments.length - 1} steps</small></button>`).join("");
    const always = doc.always.length ? `<h3>Always</h3>${doc.always.map((a) => `<pre>${esc(a.text)}</pre>`).join("")}` : "";
    return `${top}<div class="cols"><main class="canvas">${doc.screens.map((s) => drawScreen(s, doc.start, { pick: st.pick })).join("")}</main><aside class="side"><h3>Examples: play one</h3>${list || `<p class="at">The spec has no examples yet.</p>`}${always}${inspector(doc, st, doc.start)}${LEGEND}</aside></div>`;
  }
  const m = ex.moments[st.at];
  const next = ex.moments[st.at + 1];
  const screen = doc.screens.find((s) => s.name === m.screen) ?? doc.screens[0];
  const bar = `<div class="bar"><button type="button" data-go="-1"${st.at ? "" : " disabled"}>◀</button><code>${next ? `next: ${esc(next.step.text)}` : "the example ends here"}</code><button type="button" class="go" data-go="1"${next ? "" : " disabled"}>${next?.step.addr ? "Do it" : "Next"} ▶</button></div>`;
  const steps = ex.moments.map((x, i) => `<li data-at="${i}" class="${i === st.at ? "now" : i > st.at ? "later" : ""}"><code>${x.step ? esc(x.step.text) : "the app starts"}</code>${x.sees.map((s) => `<code class="see">${esc(s.text)}</code>`).join("")}</li>`).join("");
  return `${top}<div class="cols replay"><main class="canvas">${bar}${drawScreen(screen, m.facts, { next: next?.step.addr, pick: st.pick, path: m.path })}</main><aside class="side"><button type="button" class="back" data-ex="-1">← All screens</button><h3>Example: ${esc(ex.name)}</h3><ol class="steps">${steps}</ol>${inspector(doc, st, m.facts)}${LEGEND}</aside></div>`;
}

/** Mount the viewer: clicks point at spec lines, the highlighted element (or →) takes the next step. */
export function start(doc, root) {
  const st = { ex: -1, at: 0, pick: null, addr: null };
  const fromHash = () => {
    const h = new URLSearchParams(location.hash.slice(1));
    st.ex = h.has("example") && doc.examples[Number(h.get("example"))] ? Number(h.get("example")) : -1;
    st.at = Math.max(0, Math.min(Number(h.get("step")) || 0, (doc.examples[st.ex]?.moments.length ?? 1) - 1));
  };
  const render = (keepHash) => {
    root.innerHTML = page(doc, st);
    if (!keepHash) history.replaceState(null, "", st.ex < 0 ? location.pathname + location.search : `#example=${st.ex}&step=${st.at}`);
    root.querySelector(".steps .now")?.scrollIntoView({ block: "nearest" });
  };
  const move = (by) => {
    const ex = doc.examples[st.ex];
    if (!ex) return;
    st.at = Math.max(0, Math.min(st.at + by, ex.moments.length - 1));
    render();
  };
  root.addEventListener("click", (ev) => {
    const t = ev.target;
    const hit = (sel) => t.closest(sel);
    if (hit("[data-ex]")) ((st.ex = Number(hit("[data-ex]").dataset.ex)), (st.at = 0), (st.pick = null));
    else if (hit("[data-go]")) return move(Number(hit("[data-go]").dataset.go));
    else if (hit("[data-at]")) st.at = Number(hit("[data-at]").dataset.at);
    else if (hit(".canvas [data-id]")) {
      const el = hit(".canvas [data-id]");
      st.pick = Number(el.dataset.id);
      st.addr = el.dataset.addr ?? null;
      if (el.classList.contains("next")) return move(1);
    } else return;
    render();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowRight") move(1);
    else if (ev.key === "ArrowLeft") move(-1);
    else if (ev.key === "Escape" && st.ex >= 0) ((st.ex = -1), render());
  });
  addEventListener("hashchange", () => (fromHash(), render(true)));
  fromHash();
  render(true);
}
