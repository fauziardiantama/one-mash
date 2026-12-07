import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type ChatMarkdownRole, COLORS, FONTS, RADII, SPACING } from '../../theme';
import { type MathNode, parseLatex } from './latexParser';

interface MathViewProps {
  latex: string;
  role: ChatMarkdownRole;
  display?: boolean;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '−': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
  x: 'ˣ',
  y: 'ʸ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '−': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  i: 'ᵢ',
  k: 'ₖ',
  n: 'ₙ',
  x: 'ₓ',
};

function mapChars(str: string, table: Record<string, string>, fallbackPrefix: string): string {
  const chars = [...str];
  if (chars.every((c) => table[c] !== undefined)) {
    return chars.map((c) => table[c]).join('');
  }
  return `${fallbackPrefix}${str}`;
}

function nodesToInlineString(nodes: MathNode[]): string {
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
          const idx = n.index ? `${mapChars(nodesToInlineString(n.index), SUPERSCRIPT_MAP, '')}` : '';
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

function renderDisplayNodes(
  nodes: MathNode[],
  textStyle: object,
  smallStyle: object,
  barStyle: object,
  keyPrefix: string,
): ReactNode[] {
  return nodes.map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    switch (node.type) {
      case 'text':
      case 'symbol': {
        const spaced =
          node.value === '=' || node.value === '+' || node.value === '−'
            ? ` ${node.value} `
            : node.value;
        return (
          <Text key={key} style={textStyle}>
            {spaced}
          </Text>
        );
      }
      case 'space':
        return (
          <Text key={key} style={textStyle}>
            {' '}
          </Text>
        );
      case 'group':
        return (
          <View key={key} style={styles.row}>
            {renderDisplayNodes(node.children, textStyle, smallStyle, barStyle, key)}
          </View>
        );
      case 'frac':
        return (
          <View key={key} style={styles.fracCol}>
            <View style={styles.row}>
              {renderDisplayNodes(node.num, smallStyle, smallStyle, barStyle, `${key}-n`)}
            </View>
            <View style={[styles.fracBar, barStyle]} />
            <View style={styles.row}>
              {renderDisplayNodes(node.den, smallStyle, smallStyle, barStyle, `${key}-d`)}
            </View>
          </View>
        );
      case 'sqrt':
        return (
          <View key={key} style={styles.sqrtRow}>
            {node.index ? (
              <View style={styles.sqrtIndex}>
                {renderDisplayNodes(node.index, smallStyle, smallStyle, barStyle, `${key}-i`)}
              </View>
            ) : null}
            <Text style={[textStyle, styles.sqrtGlyph]}>√</Text>
            <View style={[styles.sqrtBody, barStyle]}>
              {renderDisplayNodes(node.body, textStyle, smallStyle, barStyle, `${key}-b`)}
            </View>
          </View>
        );
      case 'bigop':
        return (
          <View key={key} style={styles.bigOpCol}>
            {node.sup ? (
              <View style={styles.row}>
                {renderDisplayNodes(node.sup, smallStyle, smallStyle, barStyle, `${key}-sup`)}
              </View>
            ) : null}
            <Text style={[textStyle, styles.bigOpGlyph]}>{node.op}</Text>
            {node.sub ? (
              <View style={styles.row}>
                {renderDisplayNodes(node.sub, smallStyle, smallStyle, barStyle, `${key}-sub`)}
              </View>
            ) : null}
          </View>
        );
      case 'script':
        return (
          <View key={key} style={styles.scriptRow}>
            {renderDisplayNodes([node.base], textStyle, smallStyle, barStyle, `${key}-base`)}
            {node.sup ? (
              <View style={styles.supWrap}>
                {renderDisplayNodes(node.sup, smallStyle, smallStyle, barStyle, `${key}-sup`)}
              </View>
            ) : null}
            {node.sub ? (
              <View style={styles.subWrap}>
                {renderDisplayNodes(node.sub, smallStyle, smallStyle, barStyle, `${key}-sub`)}
              </View>
            ) : null}
          </View>
        );
    }
  });
}

export default function MathView({ latex, role, display = false }: MathViewProps) {
  const ast = parseLatex(latex);
  const isUser = role === 'user';

  if (!display) {
    return (
      <Text style={[styles.inlineText, isUser ? styles.textUser : styles.textAi]}>
        {nodesToInlineString(ast)}
      </Text>
    );
  }

  const textStyle = isUser ? styles.displayTextUser : styles.displayTextAi;
  const smallStyle = isUser ? styles.smallTextUser : styles.smallTextAi;
  const barStyle = isUser ? styles.barUser : styles.barAi;

  return (
    <View style={[styles.card, isUser ? styles.cardUser : styles.cardAi]}>
      <View style={styles.formulaRow}>
        {renderDisplayNodes(ast, textStyle, smallStyle, barStyle, 'm')}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    marginVertical: SPACING.xs,
    alignItems: 'center',
  },
  cardAi: {
    backgroundColor: COLORS.markdownCodeBg,
    borderColor: COLORS.borderMedium,
  },
  cardUser: {
    backgroundColor: COLORS.markdownUserSurface,
    borderColor: COLORS.markdownUserBorder,
  },
  formulaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlineText: {
    fontFamily: FONTS.mono,
    fontSize: 14,
  },
  textAi: {
    color: COLORS.textSecondary,
  },
  textUser: {
    color: COLORS.textPrimary,
  },
  displayTextAi: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.regular,
    fontSize: 18,
    lineHeight: 24,
  },
  displayTextUser: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.regular,
    fontSize: 18,
    lineHeight: 24,
  },
  smallTextAi: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 15,
  },
  smallTextUser: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 15,
  },
  barAi: {
    borderColor: COLORS.textSecondary,
    backgroundColor: COLORS.textSecondary,
  },
  barUser: {
    borderColor: COLORS.textPrimary,
    backgroundColor: COLORS.textPrimary,
  },
  bigOpCol: {
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: SPACING.xs,
  },
  bigOpGlyph: {
    fontSize: 28,
    lineHeight: 32,
  },
  fracCol: {
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: SPACING.xs,
  },
  fracBar: {
    height: 1,
    alignSelf: 'stretch',
    marginVertical: 2,
  },
  sqrtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 2,
  },
  sqrtIndex: {
    marginBottom: 8,
    marginRight: 1,
  },
  sqrtGlyph: {
    fontSize: 20,
    lineHeight: 24,
  },
  sqrtBody: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    backgroundColor: COLORS.gradientTransparent,
    paddingHorizontal: 3,
    paddingTop: 1,
  },
  scriptRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  supWrap: {
    marginBottom: 9,
    marginLeft: 1,
  },
  subWrap: {
    marginTop: 7,
    marginLeft: 1,
  },
});
