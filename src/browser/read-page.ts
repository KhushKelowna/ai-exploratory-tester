/** Runs inside the page: walks what a user can see and labels what can be used. Must stay self-contained. */
import type { PageNode } from "../lib/snapshot.ts";

export function readPage(): PageNode[] {
  const nodes: PageNode[] = [];
  let count = 0;
  const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();
  document.querySelectorAll("[data-ref]").forEach((e) => e.removeAttribute("data-ref"));

  const use = (el: Element, node: Omit<PageNode, "ref">) => {
    const ref = `e${++count}`;
    el.setAttribute("data-ref", ref);
    nodes.push({ ...node, ref });
  };
  const labelOf = (el: HTMLInputElement | HTMLSelectElement) => clean(el.getAttribute("aria-label") ?? el.labels?.[0]?.textContent);
  const inline = (el: Element) => !el.querySelector("a,button,input,select,h1,h2,h3,p,li,div,legend,article") && !el.matches("div,article,section,main,ul,form,fieldset,aside,header,nav");

  const visit = (child: ChildNode): void => {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = clean(child.textContent);
      if (text) nodes.push({ role: "text", name: text, states: [] });
      return;
    }
    if (!(child instanceof Element)) return;
    if (child.matches("script,style,svg,[aria-hidden=true],[hidden]")) return;
    if (child instanceof HTMLElement && getComputedStyle(child).display === "none") return;
    if (child.matches("h1,h2,h3")) {
      nodes.push({ role: "heading", name: clean(child.textContent), states: [] });
    } else if (child instanceof HTMLAnchorElement) {
      use(child, { role: "link", name: clean(child.textContent), states: child.hasAttribute("aria-current") ? ["current"] : [] });
    } else if (child instanceof HTMLButtonElement) {
      const states = [];
      if (child.disabled) states.push("disabled");
      if (child.getAttribute("aria-pressed") === "true") states.push("pressed");
      use(child, { role: "button", name: clean(child.textContent), states });
    } else if (child instanceof HTMLSelectElement) {
      use(child, { role: "combobox", name: labelOf(child), value: child.value, states: [], options: [...child.options].map((o) => o.text) });
    } else if (child instanceof HTMLInputElement) {
      const roles: Record<string, string> = { checkbox: "checkbox", radio: "radio", number: "spinbutton", date: "date", search: "searchbox" };
      const role = roles[child.type] ?? "textbox";
      const choice = role === "checkbox" || role === "radio";
      const states = choice ? [child.checked ? "checked" : "not checked"] : [];
      if (child.getAttribute("aria-invalid") === "true") states.push("invalid");
      use(child, { role, name: labelOf(child), states, ...(choice ? {} : { value: child.value }) });
    } else if (child.matches("label")) {
      // A label's text is already the name of its field; only walk it for the field inside.
      child.querySelectorAll("input").forEach(visit);
      if (!child.querySelector("input") && !document.getElementById(child.getAttribute("for") ?? "")) nodes.push({ role: "text", name: clean(child.textContent), states: [] });
    } else if (child.matches("main") && child.childElementCount === 0) {
      nodes.push({ role: "text", name: "(nothing below the menu)", states: [] });
    } else if (inline(child)) {
      const text = clean(child.textContent);
      if (text) nodes.push({ role: "text", name: text, states: [] });
    } else child.childNodes.forEach(visit);
  };
  visit(document.body);
  return nodes;
}
