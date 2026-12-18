// Pictures and icons built into main.js (see assets/README.md): esbuild turns a .png into a data: address and a
// .svg into its text (the loaders are set in package.json).
declare module "*.png" { const url: string; export default url; }
declare module "*.svg" { const text: string; export default text; }
