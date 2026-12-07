import type { MarkdownIt } from 'react-native-markdown-display';

type StateBlock = {
  bMarks: number[];
  eMarks: number[];
  tShift: number[];
  src: string;
  lineMax: number;
  parentType: string;
  line: number;
  push: (type: string, tag: string, nesting: number) => {
    block: boolean;
    content: string;
    map: [number, number];
    markup: string;
  };
};

function parseMathBlock(
  state: StateBlock,
  startLine: number,
  endLine: number,
  silent: boolean,
): boolean {
  let pos = state.bMarks[startLine] + state.tShift[startLine];
  let max = state.eMarks[startLine];

  if (pos + 2 > max) return false;
  if (state.src.slice(pos, pos + 2) !== '$$') return false;

  pos += 2;
  let firstLine = state.src.slice(pos, max);

  // Single-line block: $$ ... $$
  if (firstLine.trim().endsWith('$$')) {
    const trimmed = firstLine.trim();
    const content = trimmed.slice(0, -2).trim();
    if (silent) return true;
    state.line = startLine + 1;
    const token = state.push('math_block', 'math', 0);
    token.block = true;
    token.content = content;
    token.map = [startLine, state.line];
    token.markup = '$$';
    return true;
  }

  let nextLine = startLine;
  let foundClosing = false;
  let lastLine = '';

  while (nextLine + 1 < endLine) {
    nextLine += 1;
    const lineStart = state.bMarks[nextLine] + state.tShift[nextLine];
    const lineMax = state.eMarks[nextLine];
    if (lineStart < lineMax && state.tShift[nextLine] < 0) break;

    const lineText = state.src.slice(lineStart, lineMax);
    if (lineText.trim().endsWith('$$')) {
      const idx = lineText.lastIndexOf('$$');
      lastLine = lineText.slice(0, idx);
      foundClosing = true;
      break;
    }
  }

  if (!foundClosing) return false;
  if (silent) return true;

  const middleLines: string[] = [];
  if (firstLine.trim()) middleLines.push(firstLine.trim());
  for (let i = startLine + 1; i < nextLine; i += 1) {
    middleLines.push(state.src.slice(state.bMarks[i], state.eMarks[i]));
  }
  if (lastLine.trim()) middleLines.push(lastLine.trim());

  state.line = nextLine + 1;
  const token = state.push('math_block', 'math', 0);
  token.block = true;
  token.content = middleLines.join('\n').trim();
  token.map = [startLine, state.line];
  token.markup = '$$';
  return true;
}

export function markdownMathPlugin(md: MarkdownIt): void {
  const ruler = (md.block as unknown as {
    ruler: {
      before: (
        beforeName: string,
        ruleName: string,
        fn: typeof parseMathBlock,
        options?: { alt: string[] },
      ) => void;
    };
  }).ruler;

  ruler.before('fence', 'math_block', parseMathBlock, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });
}
