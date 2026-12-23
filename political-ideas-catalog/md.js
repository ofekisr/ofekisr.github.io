const MD_LIST = /^(\s*)([-*]|\d+\.)\s+(.*)$/;

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inlineMd(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<em>$2</em>");
}

function tableRowMd(line) {
  const cells = line.trim().replace(/^\||\|$/g, "").split("|").map(c => inlineMd(c.trim()));
  return cells.join(" | ");
}

function blockMd(lines) {
  const first = lines[0];
  const heading = first.match(/^(#{1,6})\s+(.*)$/);
  if (heading) return `<h4>${inlineMd(heading[2])}</h4>`;
  if (MD_LIST.test(first)) {
    const tag = /^\s*\d+\./.test(first) ? "ol" : "ul";
    return `<${tag}>${lines.map(l => `<li>${inlineMd(l.replace(MD_LIST, "$3"))}</li>`).join("")}</${tag}>`;
  }
  if (first.trim().startsWith("|")) {
    const rows = lines.filter(l => !/^\s*\|[\s:|-]+\|\s*$/.test(l));
    return `<p>${rows.map(tableRowMd).join("<br>")}</p>`;
  }
  return `<p>${lines.map(inlineMd).join("<br>")}</p>`;
}

function kindOf(line) {
  if (/^#{1,6}\s/.test(line)) return "heading";
  if (MD_LIST.test(line)) return "list";
  if (line.trim().startsWith("|")) return "table";
  return "text";
}

function renderMarkdown(text) {
  const blocks = [];
  let block = [];
  const flush = () => { if (block.length) blocks.push(blockMd(block)); block = []; };
  for (const line of text.split("\n")) {
    if (!line.trim()) { flush(); continue; }
    const isNewKind = block.length && (kindOf(line) !== kindOf(block[0]) || kindOf(line) === "heading");
    if (isNewKind) flush();
    block.push(line);
  }
  flush();
  return blocks.join("");
}
