import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkWebBuild } from "./check-web-ready.mjs";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");
const host = () => JSON.parse(read("../../../vercel.json"));
const association = read("../public/.well-known/apple-app-site-association");
const files = {
  "apple-app-site-association.json": association,
  ".well-known/apple-app-site-association": association,
  "download.html": '<main data-hint-download></main><script type="module" src="/assets/app.js"></script>',
  "assets/app.js": "start()",
};

test("the project sends both shared links to their files before the website fallback", () => {
  checkWebBuild(host(), name => files[name]);
  const broken = host();
  broken.rewrites.reverse();
  assert.throws(() => checkWebBuild(broken, name => files[name]), /shadowed/);
});

test("reject a missing or HTML association header and an HTML fallback body", () => {
  const broken = host();
  const rule = broken.headers.find(rule => rule.source === "/.well-known/apple-app-site-association");
  for (const headers of [[], [{ key: "Content-Type", value: "text/html" }]]) {
    rule.headers = headers;
    assert.throws(() => checkWebBuild(broken, name => files[name]), /JSON content type/);
  }
  assert.throws(() => checkWebBuild(host(), () => "<html>Hint</html>"), SyntaxError);
});

test("reject a different team, divergent copies, missing entry script and website shell", () => {
  const other = association.replace("6KG75NA257", "AAAAAAAAAA");
  assert.throws(() => checkWebBuild(host(), name => files[name] === association ? other : files[name]), /configured app/);
  for (const [key, value, problem] of [
    ["apple-app-site-association.json", other, /files differ/],
    ["assets/app.js", "", /page script/],
    ["download.html", '<div id="root"></div>', /landing page/],
  ]) {
    assert.throws(() => checkWebBuild(host(), name => name === key ? value : files[name]), problem);
  }
});
