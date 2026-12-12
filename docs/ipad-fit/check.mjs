import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

const screens = ["picker", "question", "spread", "setup", "shuffle", "cut", "pick", "reveal", "reading", "history", "ask", "profile"];
const options = { picker: "tarot-room-background-", front: "tarot-card-front-", back: "tarot-card-back-" };
const file = path => new URL(path, import.meta.url);
const snapshots = path => JSON.parse(readFileSync(file(path + "/geometry.json"), "utf8"));

function checkPage({ name, width, height, boxes }) {
  const items = boxes.map(([key, cls, x, y, w, h]) => ({ key, cls, x, y, w, h, right: x + w, bottom: y + h }));
  const get = id => {
    const item = items.find(b => b.key === id || b.cls === id);
    assert.ok(item, name + " missing " + id);
    return item;
  };
  const fills = id => {
    const { x, y, w, h } = get(id);
    assert.deepEqual([x, y, w, h], [0, 0, width, height], name + " " + id);
  };
  const atBottom = id => assert.equal(get(id).bottom, height, name + " " + id);
  const sideBySide = (left, right) => assert.ok(get(left).right <= get(right).x + 1, name + " " + left);
  const step = name.split("-")[2];
  fills("hint-app-background");
  if (step === "history") return sideBySide("hr-page", "ipad-letter");
  if (step === "profile") return sideBySide("ipad-preferences", "ipad-profile");
  if (step === "ask") return atBottom("true"); // data-keyboard-bar on Ask
  fills("tarot-phone-frame");
  if (step === "reading") {
    fills("tarot-reading-theme");
    sideBySide("ipad-spread", "tarot-reading-feed");
    assert.ok(get("tarot-reading-feed").bottom <= get("tarot-reading-composer").y + 1, name);
    return atBottom("tarot-reading-composer");
  }
  fills("tarot-room-frame");
  fills("pointer-events-none"); // first room layer, data-room-background
  const control = items.find(b => b.key === "DIV" && b.cls === "absolute");
  assert.ok(control, name + " controls");
  assert.ok(control.x >= 32 && control.x <= 48 && Math.abs(width - control.right - control.x) <= 1, name);
  if (step !== "shuffle" && step !== "cut") {
    const clip = get(step === "reveal" ? "tarot-review" : "hint-app-scroll");
    assert.ok(clip.y >= control.bottom && clip.y <= control.bottom + 8 && clip.w === width, name + " clip");
  }
  const title = get("H1");
  const guide = get("hint-guide-slot");
  assert.ok(title.y >= control.bottom && title.y <= control.bottom + 56, name + " title");
  assert.ok(guide.y >= control.bottom && guide.x > width / 2 && Math.abs(guide.right - control.right) <= 1, name + " Hint");
  assert.ok(guide.y < title.bottom && guide.bottom > title.y, name + " alignment");
  if (step in options) {
    assert.ok(get("tarot-room-primary").bottom <= height, name + " save");
    const option = items.find(b => b.key.startsWith(options[step]));
    assert.ok(option, name);
    if (width > height) sideBySide("tarot-design-front-preview", option.key);
  }
  if (step === "question") {
    atBottom("question");
    assert.ok(get("hint-app-scroll").bottom <= get("question").y + 1, name);
    const prompts = items.filter(b => b.key === "BUTTON" && b.cls === "relative");
    assert.equal(prompts.length, 6, name);
    if (width > height) assert.ok(prompts.every(b => title.right <= b.x), name);
  }
  if (step === "spread" && width > height) sideBySide("spread-preview-stage", "spread-reason");
  if (step === "pick") {
    assert.equal(get("tarot-pick-stage").w, width, name);
    const expand = items.findLast(b => b.cls === "tarot-room-pill");
    const actions = name.endsWith("chosen") ? [expand, get("tarot-room-primary")] : [expand];
    const cards = items.filter(b => b.key === "BUTTON" && b.cls === "absolute");
    assert.ok(cards.length > 0, name);
    for (const button of actions) {
      assert.ok(cards.every(b => button.right <= b.x || b.right <= button.x ||
        button.bottom <= b.y || b.bottom <= button.y), name + " card clearance");
    }
  }
  if (step === "cut") get("tarot-cut-table");
}

for (const model of ["ipad-a16", "ipad-pro-13", "iphone-18-pro"]) {
  const phone = model === "iphone-18-pro";
  const names = [];
  for (const orientation of phone ? ["portrait"] : ["portrait", "landscape"]) {
    for (const theme of ["bright", "dark"]) {
      for (const screen of phone ? screens : [...screens, "front", "back"]) {
        names.push([orientation, theme, screen].join("-"));
      }
    }
  }
  const before = snapshots("before/" + model);
  const after = snapshots("after/" + model);
  for (const set of [before, after]) assert.deepEqual(Object.keys(set).sort(), names.sort());
  let count = 0;
  for (const name of names) {
    for (const stage of ["before", "after"]) {
      assert.ok(statSync(file([stage, model, name + ".jpg"].join("/"))).size > 0);
    }
    assert.equal(after[name].name, name);
    assert.equal(after[name].pad, phone ? "phone" : "regular");
    assert.equal(after[name].width, before[name].width);
    assert.equal(after[name].height, before[name].height);
    if (phone) assert.deepEqual(after[name], before[name], name);
    else checkPage(after[name]);
    count += after[name].boxes.length;
  }
  const extra = snapshots("interactions/" + model);
  assert.equal(Object.keys(extra).length, phone ? 2 : 6);
  for (const [name, snapshot] of Object.entries(extra)) {
    assert.ok(statSync(file(["interactions", model, name + ".jpg"].join("/"))).size > 0);
    if (!phone) checkPage(snapshot);
  }
  console.log(model, names.length, "pairs,", count, "measured rectangles,", Object.keys(extra).length, "extra views");
}
