// A strict, small XML 1.0 reader for the checks: it throws on anything that
// is not well-formed (unbalanced tags, unquoted or repeated attributes, a
// bare `&` or `<`, an unknown entity, an unbound namespace prefix, a second
// root, a character XML forbids) and resolves namespaces.
//
// Node: { ns, local, qname, attrs: [{ ns, local, qname, value }], children: Node[], text }

const NAME = /^[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?$/;
const XML_NS = "http://www.w3.org/XML/1998/namespace";
// Characters XML 1.0 forbids: C0 controls but tab, LF and CR; U+FFFE, U+FFFF.
const BAD_CHAR = {
  test: (text) => {
    for (const ch of text) {
      const c = ch.codePointAt(0);
      if ((c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) || c === 0xfffe || c === 0xffff) {
        return true;
      }
    }
    return false;
  },
};

function decode(raw, where) {
  if (raw.includes("<")) throw new Error(`"<" inside ${where}`);
  return raw.replace(/&([^;\s&]*);?/g, (all, body) => {
    if (!all.endsWith(";")) throw new Error(`bare "&" in ${where}`);
    const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[body];
    if (named !== undefined) return named;
    const num = /^#x([0-9a-fA-F]+)$/.exec(body) ?? /^#([0-9]+)$/.exec(body);
    if (num) {
      const code = Number.parseInt(num[1], body[1] === "x" ? 16 : 10);
      const ch = String.fromCodePoint(code);
      if (BAD_CHAR.test(ch) || (code >= 0xd800 && code <= 0xdfff)) {
        throw new Error(`character reference &${body}; is not allowed in XML`);
      }
      return ch;
    }
    throw new Error(`unknown entity &${body}; in ${where}`);
  });
}

export function parseXml(source) {
  if (typeof source !== "string") throw new Error("not text");
  const s = source.replace(/^﻿/, "");
  if (BAD_CHAR.test(s)) throw new Error("a character XML forbids");
  let i = 0;
  const declaration = /^<\?xml\s[^?]*\?>/.exec(s);
  if (declaration) i = declaration[0].length;
  else if (s.startsWith("<?xml")) throw new Error("bad XML declaration");

  const stack = [];
  let root = null;
  let rootClosed = false;
  const scopes = [{ xml: XML_NS, "": null }];

  const resolve = (prefix, scope, isAttr) => {
    if (prefix === "" && isAttr) return null;
    if (prefix === "xmlns") return "http://www.w3.org/2000/xmlns/";
    if (!(prefix in scope)) throw new Error(`unbound namespace prefix "${prefix}"`);
    return scope[prefix];
  };

  const addText = (t) => {
    if (stack.length === 0) {
      if (t.trim() !== "") throw new Error("text outside the root element");
      return;
    }
    stack[stack.length - 1].text += t;
  };

  while (i < s.length) {
    const lt = s.indexOf("<", i);
    const chunk = lt === -1 ? s.slice(i) : s.slice(i, lt);
    if (chunk) {
      if (chunk.includes("]]>")) throw new Error(`"]]>" in text`);
      addText(decode(chunk, "text"));
    }
    if (lt === -1) break;
    i = lt;
    if (s.startsWith("<!--", i)) {
      const end = s.indexOf("-->", i + 4);
      if (end === -1) throw new Error("unclosed comment");
      if (s.slice(i + 4, end).includes("--")) throw new Error(`"--" in a comment`);
      i = end + 3;
      continue;
    }
    if (s.startsWith("<![CDATA[", i)) {
      if (stack.length === 0) throw new Error("CDATA outside the root element");
      const end = s.indexOf("]]>", i);
      if (end === -1) throw new Error("unclosed CDATA");
      stack[stack.length - 1].text += s.slice(i + 9, end);
      i = end + 3;
      continue;
    }
    if (s.startsWith("<!DOCTYPE", i)) {
      if (root !== null) throw new Error("DOCTYPE after the root");
      if (s.slice(i).match(/^<!DOCTYPE[^>]*\[/)) throw new Error("internal DTD subset");
      const end = s.indexOf(">", i);
      if (end === -1) throw new Error("unclosed DOCTYPE");
      i = end + 1;
      continue;
    }
    if (s.startsWith("<?", i)) {
      const end = s.indexOf("?>", i);
      if (end === -1) throw new Error("unclosed processing instruction");
      if (/^<\?xml[\s?]/i.test(s.slice(i, i + 6)))
        throw new Error("XML declaration not at the start");
      i = end + 2;
      continue;
    }
    if (s.startsWith("</", i)) {
      const end = s.indexOf(">", i);
      if (end === -1) throw new Error("unclosed end tag");
      const qname = s.slice(i + 2, end).trim();
      const open = stack.pop();
      if (open === undefined || open.qname !== qname) {
        throw new Error(`end tag </${qname}> does not match <${open?.qname ?? "nothing"}>`);
      }
      scopes.pop();
      if (stack.length === 0) rootClosed = true;
      i = end + 1;
      continue;
    }
    // A start tag: read up to the `>` that is not inside quotes.
    let j = i + 1;
    let quote = null;
    while (j < s.length) {
      const c = s[j];
      if (quote) {
        if (c === quote) quote = null;
      } else if (c === '"' || c === "'") quote = c;
      else if (c === ">") break;
      else if (c === "<") throw new Error("< inside a tag");
      j++;
    }
    if (j >= s.length) throw new Error("unclosed start tag");
    let body = s.slice(i + 1, j);
    const selfClosing = body.endsWith("/");
    if (selfClosing) body = body.slice(0, -1);
    const nameMatch = /^([^\s/>]+)/.exec(body);
    if (!nameMatch || !NAME.test(nameMatch[1]))
      throw new Error(`bad element name in <${body.slice(0, 30)}>`);
    const qname = nameMatch[1];
    let rest = body.slice(qname.length);
    const rawAttrs = [];
    const seen = new Set();
    while (rest.trim() !== "") {
      const m = /^\s+([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/.exec(rest);
      if (!m) throw new Error(`bad attribute in <${qname}>: ${rest.trim().slice(0, 40)}`);
      if (!NAME.test(m[1])) throw new Error(`bad attribute name ${m[1]}`);
      if (seen.has(m[1])) throw new Error(`attribute ${m[1]} repeated on <${qname}>`);
      seen.add(m[1]);
      rawAttrs.push({ qname: m[1], value: decode(m[3] ?? m[4], `attribute ${m[1]}`) });
      rest = rest.slice(m[0].length);
    }
    if (rootClosed || (root !== null && stack.length === 0))
      throw new Error("a second root element");
    const scope = { ...scopes[scopes.length - 1] };
    for (const a of rawAttrs) {
      if (a.qname === "xmlns") scope[""] = a.value === "" ? null : a.value;
      else if (a.qname.startsWith("xmlns:")) {
        if (a.value === "") throw new Error(`empty namespace for ${a.qname}`);
        scope[a.qname.slice(6)] = a.value;
      }
    }
    const [p, l] = qname.includes(":") ? qname.split(":") : ["", qname];
    const node = {
      ns: resolve(p, scope, false),
      local: l,
      qname,
      attrs: [],
      children: [],
      text: "",
    };
    const expanded = new Set();
    for (const a of rawAttrs) {
      if (a.qname === "xmlns" || a.qname.startsWith("xmlns:")) continue;
      const [ap, al] = a.qname.includes(":") ? a.qname.split(":") : ["", a.qname];
      const ans = resolve(ap, scope, true);
      const key = `${ans}|${al}`;
      if (expanded.has(key)) throw new Error(`attribute ${al} repeated on <${qname}>`);
      expanded.add(key);
      node.attrs.push({ ns: ans, local: al, qname: a.qname, value: a.value });
    }
    if (stack.length > 0) stack[stack.length - 1].children.push(node);
    else root = node;
    if (selfClosing) {
      if (stack.length === 0) rootClosed = true;
    } else {
      stack.push(node);
      scopes.push(scope);
    }
    i = j + 1;
  }
  if (stack.length > 0) throw new Error(`<${stack[stack.length - 1].qname}> is never closed`);
  if (root === null) throw new Error("no root element");
  return root;
}

export const attr = (node, local, ns = null) =>
  node.attrs.find((a) => a.local === local && a.ns === ns)?.value;

export const kids = (node, ns, local) =>
  node.children.filter((c) => c.ns === ns && (local === undefined || c.local === local));
