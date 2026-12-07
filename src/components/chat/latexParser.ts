export type MathNode =
  | { type: 'text'; value: string }
  | { type: 'symbol'; value: string }
  | { type: 'space' }
  | { type: 'group'; children: MathNode[] }
  | { type: 'frac'; num: MathNode[]; den: MathNode[] }
  | { type: 'sqrt'; body: MathNode[]; index?: MathNode[] }
  | { type: 'bigop'; op: string; sub?: MathNode[]; sup?: MathNode[] }
  | { type: 'script'; base: MathNode; sub?: MathNode[]; sup?: MathNode[] };

const COMMAND_MAP: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'ϑ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  varphi: 'ϕ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
  infty: '∞',
  partial: '∂',
  nabla: '∇',
  pm: '±',
  mp: '∓',
  times: '×',
  div: '÷',
  cdot: '·',
  circ: '∘',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ne: '≠',
  neq: '≠',
  approx: '≈',
  equiv: '≡',
  sim: '∼',
  propto: '∝',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  leftrightarrow: '↔',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  Leftrightarrow: '⇔',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  supset: '⊃',
  cup: '∪',
  cap: '∩',
  emptyset: '∅',
  forall: '∀',
  exists: '∃',
  neg: '¬',
  land: '∧',
  lor: '∨',
  ldots: '…',
  cdots: '⋯',
  degree: '°',
  angle: '∠',
  perp: '⊥',
  parallel: '∥',
};

const BIG_OPS: Record<string, string> = {
  int: '∫',
  iint: '∬',
  oint: '∮',
  sum: '∑',
  prod: '∏',
};

class LatexScanner {
  private pos = 0;

  constructor(private readonly src: string) {}

  eof(): boolean {
    return this.pos >= this.src.length;
  }

  peek(): string {
    return this.src[this.pos] ?? '';
  }

  skipSpaces(): void {
    while (!this.eof() && /\s/.test(this.src[this.pos])) {
      this.pos += 1;
    }
  }

  readGroup(): MathNode[] {
    this.skipSpaces();
    if (this.peek() !== '{') {
      const atom = this.readAtom();
      return atom ? [atom] : [];
    }
    this.pos += 1; // '{'
    const nodes = this.parseSequence('}');
    if (this.peek() === '}') this.pos += 1;
    return nodes;
  }

  readBracketGroup(): MathNode[] | undefined {
    this.skipSpaces();
    if (this.peek() !== '[') return undefined;
    this.pos += 1;
    const nodes = this.parseSequence(']');
    if (this.peek() === ']') this.pos += 1;
    return nodes;
  }

  readCommand(): string {
    this.pos += 1; // '\'
    if (this.eof()) return '';
    const ch = this.src[this.pos];
    if (!/[a-zA-Z]/.test(ch)) {
      this.pos += 1;
      return ch;
    }
    const start = this.pos;
    while (!this.eof() && /[a-zA-Z]/.test(this.src[this.pos])) {
      this.pos += 1;
    }
    return this.src.slice(start, this.pos);
  }

  readRawGroupText(): string {
    this.skipSpaces();
    if (this.peek() !== '{') return '';
    this.pos += 1;
    let depth = 1;
    const start = this.pos;
    while (!this.eof() && depth > 0) {
      const c = this.src[this.pos];
      if (c === '{') depth += 1;
      else if (c === '}') depth -= 1;
      if (depth > 0) this.pos += 1;
    }
    const out = this.src.slice(start, this.pos);
    if (this.peek() === '}') this.pos += 1;
    return out;
  }

  readScripts(): { sub?: MathNode[]; sup?: MathNode[] } {
    let sub: MathNode[] | undefined;
    let sup: MathNode[] | undefined;
    while (true) {
      this.skipSpaces();
      const ch = this.peek();
      if (ch === '_' && sub === undefined) {
        this.pos += 1;
        sub = this.readGroup();
      } else if (ch === '^' && sup === undefined) {
        this.pos += 1;
        sup = this.readGroup();
      } else {
        break;
      }
    }
    return { sub, sup };
  }

  readAtom(): MathNode | null {
    this.skipSpaces();
    if (this.eof()) return null;
    const ch = this.peek();

    if (ch === '{') {
      return { type: 'group', children: this.readGroup() };
    }

    if (ch === '\\') {
      const cmd = this.readCommand();
      if (cmd === ',' || cmd === ';' || cmd === ':' || cmd === '!' || cmd === 'quad' || cmd === 'qquad') {
        return { type: 'space' };
      }
      if (cmd === 'left' || cmd === 'right') {
        return null;
      }
      if (cmd === 'text' || cmd === 'mathrm' || cmd === 'mathbf' || cmd === 'mathit') {
        return { type: 'text', value: this.readRawGroupText() };
      }
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        const num = this.readGroup();
        const den = this.readGroup();
        return { type: 'frac', num, den };
      }
      if (cmd === 'sqrt') {
        const index = this.readBracketGroup();
        const body = this.readGroup();
        return { type: 'sqrt', body, ...(index ? { index } : {}) };
      }
      if (BIG_OPS[cmd]) {
        const { sub, sup } = this.readScripts();
        return { type: 'bigop', op: BIG_OPS[cmd], sub, sup };
      }
      if (COMMAND_MAP[cmd]) {
        return { type: 'symbol', value: COMMAND_MAP[cmd] };
      }
      return { type: 'text', value: cmd };
    }

    this.pos += 1;
    if (ch === '-') return { type: 'symbol', value: '−' };
    return { type: 'text', value: ch };
  }

  parseSequence(stopChar?: string): MathNode[] {
    const out: MathNode[] = [];
    while (!this.eof()) {
      this.skipSpaces();
      if (this.eof()) break;
      if (stopChar && this.peek() === stopChar) break;

      const atom = this.readAtom();
      if (!atom) continue;

      if (atom.type !== 'bigop' && atom.type !== 'space') {
        const { sub, sup } = this.readScripts();
        if (sub || sup) {
          out.push({ type: 'script', base: atom, sub, sup });
          continue;
        }
      }
      out.push(atom);
    }
    return out;
  }
}

export function parseLatex(src: string): MathNode[] {
  return new LatexScanner(src.trim()).parseSequence();
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ', x: 'ˣ', y: 'ʸ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎', a: 'ₐ', e: 'ₑ', i: 'ᵢ', k: 'ₖ', n: 'ₙ', x: 'ₓ',
};

function mapChars(str: string, table: Record<string, string>, fallbackPrefix: string): string {
  const chars = [...str];
  return chars.every((c) => table[c] !== undefined)
    ? chars.map((c) => table[c]).join('')
    : `${fallbackPrefix}${str}`;
}

export function nodesToInlineString(nodes: MathNode[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case 'text':
        case 'symbol':
          return n.value;
        case 'space':
          return ' ';
        case 'group':
          return nodesToInlineString(n.children);
        case 'frac':
          return `(${nodesToInlineString(n.num)})/(${nodesToInlineString(n.den)})`;
        case 'sqrt': {
          const idx = n.index ? mapChars(nodesToInlineString(n.index), SUPERSCRIPT_MAP, '') : '';
          return `${idx}√(${nodesToInlineString(n.body)})`;
        }
        case 'bigop': {
          const sub = n.sub ? mapChars(nodesToInlineString(n.sub), SUBSCRIPT_MAP, '_') : '';
          const sup = n.sup ? mapChars(nodesToInlineString(n.sup), SUPERSCRIPT_MAP, '^') : '';
          return `${n.op}${sub}${sup}`;
        }
        case 'script': {
          const base = nodesToInlineString([n.base]);
          const sub = n.sub ? mapChars(nodesToInlineString(n.sub), SUBSCRIPT_MAP, '_') : '';
          const sup = n.sup ? mapChars(nodesToInlineString(n.sup), SUPERSCRIPT_MAP, '^') : '';
          return `${base}${sub}${sup}`;
        }
      }
    })
    .join('');
}
