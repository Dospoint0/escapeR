// Run with Node and playwright-core installed, from the module root.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");

async function test(browser, generation) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error));
  await page.evaluate(generation => {
    window.hooks = {};
    window.Hooks = { once: (name, fn) => hooks[name] = fn };
    window.game = {
      release: { generation },
      settings: {
        register: (_, key, config) => window.saved = config.default,
        registerMenu: (_, key, menu) => window.Menu = menu.type,
        get: () => saved,
        set: async (_, key, value) => {
          if (window.fail) throw Error("Simulated failure");
          window.saved = value;
        }
      }
    };
    window.ui = { notifications: { info() {}, error: message => window.failure = message } };
    class ApplicationV2 {
      async close(...args) { this.closed = args; return this; }
    }
    class Application { async close() { this.closed = true; } }
    class CameraPopout extends ApplicationV2 {}
    window.foundry = { applications: { api: { ApplicationV2 }, apps: { av: { CameraPopout } } } };
    if (generation === 12) {
      window.Application = Application;
      window.FormApplication = class extends Application {};
      window.jQuery = el => ({ 0: el, jquery: true });
    } else foundry.appv1 = { api: { Application } };
    window.libWrapper = {
      register(id, path, handler, type) {
        if (type !== "MIXED") throw Error("Unexpected wrapper type");
        const proto = path.split(".").slice(0, -1).reduce((obj, key) => obj[key], window);
        const close = proto.close;
        proto.close = function(...args) { return handler.call(this, close.bind(this), ...args); };
      }
    };
  }, generation);
  await page.addScriptTag({ path: "escapeR.js" });
  await page.evaluate(async generation => {
    hooks.init();
    hooks.ready();
    if (window.failure) throw Error(failure);
    window.menu = new Menu();
    window.renderMenu = async () => {
      if (generation === 12) {
        document.body.replaceChildren((await menu._renderInner())[0]);
      } else menu._replaceHTML(await menu._renderHTML(), document.body);
    };
    await renderMenu();
  }, generation);
  assert.deepEqual(await page.locator("input:checked").evaluateAll(inputs => inputs.map(i => i.value)),
    ["camera-view", "detached"]);
  await page.evaluate(async () => {
    saved = { selected: ["popout", "combat-tracker", "other"], custom: ['a"><img src=x>'] };
    await renderMenu();
  });
  assert.equal(await page.locator("img").count(), 0);
  assert.equal(await page.locator('[name=custom]').inputValue(), 'a"><img src=x>, other');
  await page.fill("[name=custom]", " test, , test ");
  if (generation === 12) await page.evaluate(() => menu._updateObject());
  else {
    await page.evaluate(() => window.fail = true);
    await page.click("button");
    assert.equal(await page.evaluate(() => !!window.failure && !menu.closed), true);
    await page.evaluate(() => window.fail = false);
    await page.click("button");
    await page.waitForFunction(() => menu.closed);
  }
  assert.deepEqual(await page.evaluate(() => saved),
    { selected: ["camera-view", "combat-tracker"], custom: ["test"] });
  await page.evaluate(async () => {
    const { api, apps } = foundry.applications;
    const legacy = foundry.appv1?.api.Application ?? window.Application;
    const parent = document.createElement("div");
    const el = parent.appendChild(document.createElement("div"));
    const esc = { closeKey: true };
    for (const app of [new api.ApplicationV2(), new legacy(), new apps.av.CameraPopout()]) {
      app.element = app instanceof legacy ? { jquery: true, 0: el } : el;
      parent.className = "test";
      await app.close(esc);
      if (app.closed) throw Error("Ancestor protection failed");
      parent.className = "";
      el.className = app instanceof apps.av.CameraPopout ? "" : "camera-view";
      await app.close(esc);
      if (app.closed) throw Error("Camera protection failed");
      await app.close();
      if (!app.closed) throw Error("Manual close blocked");
    }
    saved = { selected: [], custom: [] };
    const app = new api.ApplicationV2();
    el.className = "camera-view";
    app.element = el;
    await app.close(esc, 42);
    if (app.closed[0] !== esc || app.closed[1] !== 42) throw Error("Arguments lost");
  });
  assert.deepEqual(errors, []);
  await page.close();
  console.log("Passed simulated Foundry", generation);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const generation of [12, 13, 14]) await test(browser, generation);
  } finally {
    await browser.close();
  }
})();
