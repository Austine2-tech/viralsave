// Writes the page's text into dist/index.html so search engines and
// link previews can read it before any JavaScript runs.
import { readFile, writeFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createServer } from "vite";

const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});

try {
  const { default: App } = await vite.ssrLoadModule("/src/App.jsx");
  const file = "dist/index.html";
  const html = await readFile(file, "utf8");
  const body = renderToString(createElement(App));

  await writeFile(
    file,
    html.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`)
  );
} finally {
  await vite.close();
}
