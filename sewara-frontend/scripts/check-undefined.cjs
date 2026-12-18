const path = require("path");
const { createRequire } = require("module");
const req = createRequire(path.join(process.cwd(), "package.json"));
const parser = req("@babel/parser");
const traverse = req("@babel/traverse").default;
const fs = require("fs");

const GLOBALS = new Set([
  "console", "window", "document", "globalThis", "self", "top", "parent",
  "Math", "JSON", "Date", "Object", "Array", "String", "Number", "Boolean",
  "Promise", "Map", "Set", "WeakMap", "WeakSet", "RegExp", "Error", "TypeError",
  "Symbol", "BigInt", "Intl", "Reflect", "Proxy",
  "parseInt", "parseFloat", "isNaN", "isFinite", "encodeURIComponent",
  "decodeURIComponent", "encodeURI", "decodeURI", "atob", "btoa",
  "setTimeout", "clearTimeout", "setInterval", "clearInterval",
  "queueMicrotask", "requestAnimationFrame", "cancelAnimationFrame",
  "structuredClone", "fetch", "AbortController", "Head",
  "FormData", "Blob", "File", "FileReader", "URL", "URLSearchParams",
  "Image", "Event", "CustomEvent", "KeyboardEvent", "DragEvent", "MouseEvent",
  "MutationObserver", "IntersectionObserver", "ResizeObserver", "matchMedia",
  "localStorage", "sessionStorage", "navigator", "location", "history",
  "getComputedStyle", "alert", "confirm", "prompt", "performance", "crypto",
  "undefined", "NaN", "Infinity", "arguments", "process",
]);

// Pemeriksa ikatan nama: cari identifier yang dipakai tapi tidak terikat
// (kelas bug hasil rename saat ekstraksi komponen: setChatIsi hilang, dst.).
const DEFAULT_GLOBS = [
  "src/app/dashboard/status/**/*.js",
  "src/features/status/**/*.js",
  "src/features/status/**/*.jsx",
];
const argv = process.argv.slice(2);
const files = (argv.length ? argv : DEFAULT_GLOBS).flatMap((p) =>
  p.includes("*") ? fs.globSync(p) : [p],
);
let total = 0;
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  const ast = parser.parse(src, { sourceType: "module", plugins: ["jsx"] });
  const bad = [];
  traverse(ast, {
    Program(programPath) {
      programPath.traverse({
        ReferencedIdentifier(p) {
          if (p.scope.hasBinding(p.node.name, true)) return;
          if (GLOBALS.has(p.node.name)) return;
          // JSX intrinsic tag (<div>) tidak perlu binding
          if (p.parentPath.isJSXOpeningElement() || p.parentPath.isJSXClosingElement()) return;
          bad.push(`${p.node.name} @ ${p.node.loc.start.line}`);
        },
        // `const x = x;` / `let a = a;` -> TDZ saat render (kelas bug hasil
        // rename: nilai lama & baru jadi nama yang sama).
        VariableDeclarator(p) {
          const id = p.node.id;
          if (id.type !== "Identifier") return;
          const name = id.name;
          const binding = p.scope.getBinding(name);
          let selfRef = false;
          const cek = (q) => {
            if (q.node.name === name && q.scope.getBinding(name) === binding)
              selfRef = true;
          };
          const initPath = p.get("init");
          if (initPath.node && initPath.node.type === "Identifier") cek(initPath);
          else initPath.traverse({ ReferencedIdentifier: cek });
          if (selfRef) bad.push(`SELF-REF ${name} @ ${p.node.loc.start.line}`);
        },
      });
    },
  });
  total += bad.length;
  console.log(bad.length ? "ISSUE     " + f : "ok        " + f, bad.join(", "));
}
console.log("total undefined:", total);
process.exitCode = total ? 1 : 0;