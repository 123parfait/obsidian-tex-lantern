// Obsidian's official checks for community plugins (the same ones the plugin review runs): npm run lint
// (checks src/ and tests/ only: other folders in a working copy, like your own tools or old packages, are not code
// of the plugin)
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores(["node_modules", "main.js", "tests/.run", "tests/ui", "scripts", "docs", "安装包*/**", "releases/**", "**/*.zip"]), // old install packages are built files, not source
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: ["eslint.config.mjs"] } },
    },
  },
]);
