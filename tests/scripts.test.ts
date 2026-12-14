// Project scripts (npm test runs check-structure first): paths must work on Windows too.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq } from "./harness";
// @ts-expect-error plain JavaScript helper shared with the scripts
import { projectRoot } from "../scripts/paths.mjs";

const root = projectRoot as (url: string, windows?: boolean) => string;
eq("Windows folder with a drive letter and spaces", root("file:///D:/My%20Notes/TeX%20Lantern/scripts/check-structure.mjs", true), "D:\\My Notes\\TeX Lantern");
eq("Mac / Linux folder", root("file:///home/me/TeX%20Lantern/scripts/check-structure.mjs", false), "/home/me/TeX Lantern");

// Lint checks the source only: old install packages ("安装包 v0.2.0/main.js") are built files (review P2)
import { readFileSync } from "fs";
const lintConfig = readFileSync(new URL("../eslint.config.mjs", import.meta.url), "utf8");
eq("lint skips old install packages", lintConfig.includes('"安装包*/**"'), true);
