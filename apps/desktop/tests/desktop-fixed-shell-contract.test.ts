import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const appCss = await readFile(new URL("../src/App.css", import.meta.url), "utf8");
const shellCss = await readFile(new URL("../src/app/shell/app-shell.css", import.meta.url), "utf8");

test("desktop shell fills the space below the title bar instead of scrolling the document", () => {
  assert.match(appCss, /html,[\s\S]*body,[\s\S]*#root[\s\S]*height:\s*100%/u);
  assert.match(appCss, /html,[\s\S]*body,[\s\S]*#root[\s\S]*overflow:\s*hidden/u);
  assert.match(appCss, /\.desktop-root__content\s*\{[^}]*grid-template-rows:\s*auto minmax\(0, 1fr\)/u);
  assert.match(appCss, /\.desktop-root__content\s*\{[^}]*min-height:\s*0;[^}]*overflow:\s*hidden/u);
  assert.match(shellCss, /\.app-shell\s*\{[^}]*height:\s*100%/u);
  assert.match(shellCss, /\.app-shell\s*\{[^}]*overflow:\s*hidden/u);
});

test("top bar and brand stay fixed while content regions scroll", () => {
  assert.match(shellCss, /\.app-shell__workspace\s*\{[^}]*grid-template-rows:\s*4\.25rem minmax\(0, 1fr\)/u);
  assert.match(shellCss, /\.app-shell__workspace\s*\{[^}]*overflow:\s*hidden/u);
  assert.match(shellCss, /\.app-shell__main\s*\{[^}]*overflow-y:\s*auto/u);

  assert.match(shellCss, /\.app-shell__sidebar\s*\{[^}]*grid-template-rows:\s*6\.85rem minmax\(0, 1fr\)/u);
  assert.match(shellCss, /\.app-shell__sidebar\s*\{[^}]*overflow:\s*hidden/u);
  assert.match(shellCss, /\.app-shell__nav\s*\{[^}]*overflow-y:\s*auto/u);
});

test("viewport lock does not break print output", () => {
  assert.match(appCss, /@media print[\s\S]*#root[\s\S]*height:\s*auto/u);
  assert.match(appCss, /@media print[\s\S]*overflow:\s*visible/u);
});
