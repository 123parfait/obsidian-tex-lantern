// Stand-in for the "obsidian" package in tests (the real one only exists inside the app).
// Only what files under test touch at load time; nothing here is called by the checks.
export class Modal { constructor(..._a: unknown[]) {} }
export class Notice { constructor(..._a: unknown[]) {} }
export class Setting { constructor(..._a: unknown[]) {} }
export const Platform = { isMobile: false, isDesktop: true };
