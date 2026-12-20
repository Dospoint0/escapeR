const MODULE_ID = "escapeR";

const AVAILABLE_CLASSES = {
  "camera-view":      "Camera Popouts",
  "actor-sheet":      "Actor Sheets",
  "journal-sheet":    "Journal Sheets",
  "playlist":         "Playlists",
  "combat-tracker":   "Combat Tracker",
  "sidebar-popout":   "Sidebar Popouts",
  "detached":         "Detached Windows",
  "wgtngmMiniPlayer": "WGTNGM Mini Player"
};

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "protectedClasses", {
    scope: "client",
    config: false,
    type: Object,
    default: {
      selected: ["camera-view", "detached"],
      custom: []
    }
  });

  game.settings.registerMenu(MODULE_ID, "protectedClassesMenu", {
    name: "Protected Windows",
    label: "Configure Protected Windows",
    hint: "Choose which windows should ignore Escape.",
    icon: "fas fa-window-maximize",
    type: game.release.generation === 12 ? legacyConfig() : IgnoreEscConfig,
    restricted: false
  });
});

function parseClasses(value) {
  const entries = Array.isArray(value) ? value : [value];
  return [...new Set(entries.filter(entry => typeof entry === "string")
    .flatMap(entry => entry.split(",")).map(entry => entry.trim()).filter(Boolean))];
}

function getSettings() {
  const settings = game.settings.get(MODULE_ID, "protectedClasses") ?? {};
  // Earlier builds used either class name for the camera checkbox.
  const selected = parseClasses(settings.selected)
    .map(key => key === "popout" ? "camera-view" : key);
  const unknown = selected.filter(key => !Object.hasOwn(AVAILABLE_CLASSES, key));
  return { selected, custom: parseClasses([...parseClasses(settings.custom), ...unknown]) };
}

function isProtected(app) {
  const { selected, custom } = getSettings();
  const classes = [...selected, ...custom];
  if (selected.includes("camera-view")) {
    const CameraPopout = foundry.applications.apps?.av?.CameraPopout;
    if (CameraPopout && app instanceof CameraPopout) return true;
    classes.push("camera-view-popout", "camera-popout", "popout");
  }

  const element = app.element;
  let node = element?.jquery ? element[0] : element;
  for (; node; node = node.parentElement) {
    if (classes.some(cls => node.classList?.contains(cls))) return true;
  }
  return false;
}

async function closeWrapper(wrapped, ...args) {
  if (args[0]?.closeKey && isProtected(this)) return this;
  return wrapped(...args);
}

Hooks.once("ready", () => {
  const wrapper = globalThis.libWrapper;
  if (!wrapper) {
    ui.notifications.error("escapeR requires libWrapper. Install and enable it to protect windows.");
    return;
  }

  const targets = ["foundry.applications.api.ApplicationV2.prototype.close"];
  if (foundry.appv1?.api?.Application) {
    targets.push("foundry.appv1.api.Application.prototype.close");
  } else if (game.release.generation === 12 && globalThis.Application) {
    targets.push("Application.prototype.close");
  }

  for (const target of targets) {
    try {
      wrapper.register(MODULE_ID, target, closeWrapper, "MIXED");
    } catch (error) {
      console.error(`escapeR | Failed to wrap ${target}`, error);
      ui.notifications.error(`escapeR could not protect windows using ${target}.`);
    }
  }
});

const TITLE = "Ignore Escape – Protected Windows";

function createForm() {
  const { selected, custom } = getSettings();
  const form = document.createElement("form");
  form.className = "flexcol";
  form.innerHTML = `
    <fieldset class="flexcol">
      <legend>Windows to keep open on Escape</legend>
      ${Object.entries(AVAILABLE_CLASSES).map(([key, label]) => `
        <label class="checkbox">
          <input type="checkbox" name="selected" value="${key}" ${selected.includes(key) ? "checked" : ""}>
          ${label}
        </label>
      `).join("")}
    </fieldset>
    <label>Custom CSS classes
      <input type="text" name="custom" placeholder="my-module-sheet, cool-window">
    </label>
    <p class="notes">Enter comma-separated class names from the window or its ancestors, without leading dots.</p>
    <footer class="sheet-footer flexrow">
      <button type="submit"><i class="far fa-save"></i> Save</button>
    </footer>
  `;
  form.elements.custom.value = custom.join(", ");
  return form;
}

async function saveForm(form) {
  const data = new FormData(form);
  const selected = data.getAll("selected");
  const custom = parseClasses(data.get("custom"));
  await game.settings.set(MODULE_ID, "protectedClasses", { selected, custom });
  ui.notifications.info("escapeR: settings updated");
}

class IgnoreEscConfig extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "ignore-esc-config",
    window: { title: TITLE, resizable: false },
    position: { width: 400 }
  };

  async _renderHTML() {
    return createForm();
  }

  _replaceHTML(form, content) {
    content.replaceChildren(form);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      try {
        await saveForm(form);
      } catch (error) {
        console.error("escapeR | Failed to save settings", error);
        ui.notifications.error("escapeR could not save your settings. Please try again.");
        return;
      }
      await this.close();
    });
  }
}

// V12 settings menus expect FormApplication. Avoid accessing legacy globals on newer versions.
function legacyConfig() {
  return class IgnoreEscConfigV12 extends FormApplication {
    static get defaultOptions() {
      return { ...super.defaultOptions, id: "ignore-esc-config", title: TITLE, width: 400 };
    }

    async _renderInner() {
      this.form = createForm();
      return jQuery(this.form);
    }

    async _updateObject() {
      await saveForm(this.form);
    }
  };
}
