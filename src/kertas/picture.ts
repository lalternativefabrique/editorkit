import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { NodeView } from "@tiptap/pm/view";

/** What an image says beside its address: `rights` and `rightsUntil` (YYYY-MM-DD) stay inside the app. */
export interface PictureFields {
  alt: string;
  caption: string;
  credit: string;
  rights: string;
  rightsUntil: string;
}

type Field = keyof PictureFields;

const FIELDS: { name: Field; label: string; type?: string }[] = [
  { name: "caption", label: "Légende" },
  { name: "credit", label: "Crédit" },
  { name: "alt", label: "Texte alternatif : ce que montre l’image" },
  { name: "rights", label: "Droits (reste interne)" },
  { name: "rightsUntil", label: "Droits jusqu’au", type: "date" },
];

const said = (node: PMNode, field: Field) => (node.attrs[field] as string | null) ?? "";

/** The line printed under an image. */
export const printedUnder = (caption: string, credit: string) => [caption, credit].filter(Boolean).join(" — ");

// A copied image leaves the app as HTML, where its rights must not go: they
// are kept here to come back when it is pasted again.
const rightsOf = new Map<string, Pick<PictureFields, "rights" | "rightsUntil">>();

function keepRights(node: PMNode) {
  const src = node.attrs.src as string | null;
  if (src) rightsOf.set(src, { rights: said(node, "rights"), rightsUntil: said(node, "rightsUntil") });
}

export const pictureAttributes = {
  caption: written("caption"),
  credit: written("credit"),
  rights: internal("rights"),
  rightsUntil: internal("rightsUntil"),
};

function written(name: "caption" | "credit") {
  return {
    default: "",
    parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) ?? "",
    renderHTML: (attrs: Record<string, unknown>) => (attrs[name] ? { [`data-${name}`]: attrs[name] } : {}),
  };
}

function internal(name: "rights" | "rightsUntil") {
  return {
    default: "",
    parseHTML: (el: HTMLElement) => rightsOf.get(el.getAttribute("src") ?? "")?.[name] ?? "",
    renderHTML: () => ({}),
  };
}

/** An image with its fields under it to write, and the printed line to read. */
export function pictureView(editor: Editor, node: PMNode, getPos: () => number | undefined, paintImage: (img: HTMLImageElement, node: PMNode) => void): NodeView {
  let current = node;
  const dom = document.createElement("figure");
  dom.className = "kertas-picture";
  const img = document.createElement("img");
  const printed = document.createElement("figcaption");
  const form = document.createElement("div");
  form.className = "kertas-picture-fields";
  form.contentEditable = "false";
  printed.contentEditable = "false";

  const inputs = FIELDS.map(({ name, label, type = "text" }) => {
    const row = document.createElement("label");
    const words = document.createElement("span");
    words.textContent = label;
    const input = document.createElement("input");
    input.type = type;
    input.addEventListener("input", () => {
      const at = getPos();
      if (at === undefined || !editor.isEditable) return paint();
      editor.view.dispatch(editor.state.tr.setNodeAttribute(at, name, input.value));
    });
    row.append(words, input);
    form.append(row);
    return { name, input };
  });

  function paint() {
    paintImage(img, current);
    keepRights(current);
    for (const { name, input } of inputs) if (input.value !== said(current, name)) input.value = said(current, name);
    printed.textContent = printedUnder(said(current, "caption"), said(current, "credit"));
  }

  dom.append(img, printed, form);
  paint();
  return {
    dom,
    update: (next) => {
      if (next.type !== current.type) return false;
      current = next;
      paint();
      return true;
    },
    stopEvent: (event) => form.contains(event.target as globalThis.Node),
    ignoreMutation: () => true,
  };
}
