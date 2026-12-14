// Obsidian's official checks for community plugins (the same ones the plugin review runs): npm run lint
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores(["node_modules", "main.js", "tests/.run.mjs", "scripts", "docs", "安装包*/**", "releases/**", "**/*.zip"]), // old install packages are built files, not source
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: ["eslint.config.mjs"] } },
    },
  },
]);
