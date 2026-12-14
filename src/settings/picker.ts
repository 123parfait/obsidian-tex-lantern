// A dropdown drawn with Obsidian's own menu instead of the system <select> popup,
// so it looks the same as the rest of Obsidian on every OS and theme.
import { Menu, Setting } from "obsidian";

export interface PickerOption { value: string; label: string }

export function addPicker(setting: Setting, options: PickerOption[], current: string, onPick: (value: string) => void,
  fallbackLabel = current) {
  setting.addButton(b => {
    const label = options.find(o => o.value === current)?.label ?? fallbackLabel;
    b.setButtonText(label + "  ▾");
    b.buttonEl.addClass("tl-picker");
    b.onClick(() => {
      const menu = new Menu();
      for (const o of options)
        menu.addItem(i => i.setTitle(o.label).setChecked(o.value === current).onClick(() => onPick(o.value)));
      const r = b.buttonEl.getBoundingClientRect();
      menu.showAtPosition({ x: r.left, y: r.bottom + 4 });
    });
  });
}
