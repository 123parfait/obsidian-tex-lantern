import type TexLantern from "../main";
import { T } from "../i18n";

/** Small light in the status bar: click to pause / resume suggestions. */
export function addStatusLight(plugin: TexLantern) {
  const light = plugin.addStatusBarItem();
  light.addClass("tl-light", "mod-clickable");
  const paint = () => {
    light.setText(plugin.settings.enabled ? "✦ TeX" : "✧ TeX");
    light.toggleClass("is-off", !plugin.settings.enabled);
    light.setAttr("aria-label", plugin.settings.enabled ? T("TeX Lantern 提示中，点一下暂停", "TeX Lantern on — click to pause") : T("TeX Lantern 已暂停，点一下继续", "TeX Lantern paused — click to resume"));
  };
  paint();
  plugin.paintLight = paint;
  light.onClickEvent(async () => {
    plugin.settings.enabled = !plugin.settings.enabled;
    await plugin.saveData(plugin.settings);
    paint();
  });
}
