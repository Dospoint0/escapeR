# Ignore Escape for Selected Windows

Keep camera popouts and other selected windows open when you press **Escape** in Foundry VTT. You can still close a protected window with its **X** button.

## Installation

1. In **Add-on Modules → Install Module**, paste the [latest manifest URL](https://github.com/Dospoint0/escapeR/releases/latest/download/module.json).
2. Install the module and its required dependency, **libWrapper**.
3. Enable both modules in your world.

## Choosing windows

Open **Configure Settings → Ignore Escape for Selected Windows → Configure Protected Windows**. Choose the windows to protect and click **Save**. Changes apply immediately on this client. New installations protect camera popouts and detached windows. Existing settings take precedence.

For other windows, enter CSS class names separated by commas, without leading dots. For example, `my-module-sheet, cool-window` protects a window if either class appears on its outer element or an ancestor. A class on a shared container can protect multiple windows. The camera preset also matches the generic `popout` class used by some modules.

## Compatibility

Targets Foundry VTT 12–14. Protection applies when Foundry calls the application's close method with `closeKey` set. Modules that handle Escape independently may bypass this behavior.

## License

MIT
