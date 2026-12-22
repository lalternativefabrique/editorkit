// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it } from "vitest";

import { writingExtensions } from "./writing";

const picture = { src: "rush:r-1", alt: "Des camions à quai", caption: "Le quai, la nuit", credit: "Studio Quai", rights: "un an, web seul", rightsUntil: "2027-12-31" };
const upload = async () => "rush:r-2";
let editor: Editor;

function open(pictures: boolean, attrs: Record<string, string> = picture) {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    extensions: [StarterKit, ...writingExtensions({ pictures, upload, resolve: async (src) => `blob:${src}` })],
    content: { type: "doc", content: [{ type: "image", attrs }, { type: "paragraph" }] },
  });
  return editor;
}

const image = () => editor.getJSON().content?.find((node) => node.type === "image")?.attrs;
const input = (label: string) => [...editor.view.dom.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.querySelector("input")!;

function drop(name: string) {
  const files = [new File(["x"], name, { type: "image/jpeg" })];
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData: { files, getData: () => "", types: ["Files"] } });
  editor.view.someProp("handlePaste", (handle) => handle(editor.view, event as unknown as ClipboardEvent, editor.state.doc.slice(0, 0)));
  return new Promise((done) => setTimeout(done, 10));
}

afterEach(() => editor.destroy());

describe("an image with its fields", () => {
  it("writes each field into the document", () => {
    open(true, { src: "rush:r-1" });
    for (const [label, value] of [["Légende", "Le quai"], ["Crédit", "Studio Quai"], ["Texte alternatif", "Des camions"], ["Droits (", "web seul"], ["Droits jusqu", "2027-01-31"]]) {
      input(label).value = value;
      input(label).dispatchEvent(new Event("input"));
    }
    expect(image()).toMatchObject({ caption: "Le quai", credit: "Studio Quai", alt: "Des camions", rights: "web seul", rightsUntil: "2027-01-31" });
  });

  it("changes nothing in a text open to read", () => {
    open(true).setEditable(false);
    input("Légende").value = "Autre";
    input("Légende").dispatchEvent(new Event("input"));
    expect(image()).toMatchObject(picture);
    expect(input("Légende").value).toBe(picture.caption);
  });

  it("prints the caption and the credit, never the rights", () => {
    open(true);
    expect(editor.view.dom.querySelector("figcaption")?.textContent).toBe("Le quai, la nuit — Studio Quai");
    const html = editor.getHTML();
    expect(html).toContain("Studio Quai");
    expect(html).not.toContain("web seul");
    expect(html).not.toContain("2027");
  });

  it("gives a pasted image its rights back", () => {
    const html = open(true).getHTML();
    editor.commands.setContent(html);
    expect(image()).toMatchObject(picture);
  });

  it("takes no words from the file's name", async () => {
    open(true);
    await drop("source-dupont.jpg");
    expect(JSON.stringify(editor.getJSON())).toContain("rush:r-2");
    expect(JSON.stringify(editor.getJSON())).not.toContain("dupont");
  });
});

describe("an image of a note", () => {
  it("stays a plain image named after its file", async () => {
    open(false, { src: "rush:r-1" });
    expect(Object.keys(image()!)).not.toContain("credit");
    expect(editor.view.dom.querySelector("figure")).toBeNull();
    await drop("plan.jpg");
    expect(JSON.stringify(editor.getJSON())).toContain('"alt":"plan"');
  });
});
