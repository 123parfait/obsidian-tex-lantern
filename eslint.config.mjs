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
  {
    files: ["src/**/*.ts"],
    // The scan of the community directory runs an older version of the checks above (0.4), stricter in three places: 0.5.3
    // passed here and failed there (`style.transform = ""`). Those are spelled out here, not to install both versions.
    rules: {
      "no-restricted-syntax": ["error",
        { selector: "AssignmentExpression[left.object.property.name='style'][right.type='Literal']", message: "The community scan refuses a fixed value on .style: use a CSS class, or style.removeProperty() to clear one." },
        { selector: "CallExpression[callee.property.name='createElement']", message: "Use Obsidian's createEl / createDiv / createSpan (the community scan asks for them)." },
        { selector: "TSIntersectionType:has(> TSTypeLiteral) > TSTypeReference[typeName.name='Plugin']", message: "Write `interface X extends Plugin { settings: … }`: in `Plugin & { settings }` the community scan sees Plugin.settings of Obsidian 1.13 and reports an error." },
      ],
      "@typescript-eslint/no-misused-promises": "error",
    },
  },
]);
