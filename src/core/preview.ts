// What may go into the rendered preview. The preview uses Obsidian's own math renderer, which is shared by the
// whole app: a definition inside a preview (\newcommand, \def…) would change every other formula. Those get no preview.
const DEFINES = /\\(?:re)?newcommand|\\providecommand|\\def(?![a-zA-Z])|\\let(?![a-zA-Z])|\\gdef|\\global|\\DeclareMathOperator|\\newenvironment/;

export const previewable = (text: string) => !DEFINES.test(text);
