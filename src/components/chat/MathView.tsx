import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type ChatMarkdownRole, COLORS, FONTS, RADII, SPACING } from '../../theme';
import { type MathNode, nodesToInlineString, parseLatex } from './latexParser';

interface MathViewProps {
  latex: string;
  role: ChatMarkdownRole;
  display?: boolean;
}

function renderDisplayNodes(
  nodes: MathNode[],
  textStyle: object,
  smallStyle: object,
  barColorStyle: object,
  borderColorStyle: object,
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
            {renderDisplayNodes(node.children, textStyle, smallStyle, barColorStyle, borderColorStyle, key)}
          </View>
        );
      case 'frac':
        return (
          <View key={key} style={styles.fracCol}>
            <View style={styles.row}>
              {renderDisplayNodes(node.num, smallStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-n`)}
            </View>
            <View style={[styles.fracBar, barColorStyle]} />
            <View style={styles.row}>
              {renderDisplayNodes(node.den, smallStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-d`)}
            </View>
          </View>
        );
      case 'sqrt':
        return (
          <View key={key} style={styles.sqrtRow}>
            {node.index ? (
              <View style={styles.sqrtIndex}>
                {renderDisplayNodes(node.index, smallStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-i`)}
              </View>
            ) : null}
            <Text style={[textStyle, styles.sqrtGlyph]}>√</Text>
            <View style={[styles.sqrtBody, borderColorStyle]}>
              {renderDisplayNodes(node.body, textStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-b`)}
            </View>
          </View>
        );
      case 'bigop':
        return (
          <View key={key} style={styles.bigOpCol}>
            {node.sup ? (
              <View style={styles.row}>
                {renderDisplayNodes(node.sup, smallStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-sup`)}
              </View>
            ) : null}
            <Text style={[textStyle, styles.bigOpGlyph]}>{node.op}</Text>
            {node.sub ? (
              <View style={styles.row}>
                {renderDisplayNodes(node.sub, smallStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-sub`)}
              </View>
            ) : null}
          </View>
        );
      case 'script':
        return (
          <View key={key} style={styles.scriptRow}>
            {renderDisplayNodes([node.base], textStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-base`)}
            {node.sup ? (
              <View style={styles.supWrap}>
                {renderDisplayNodes(node.sup, smallStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-sup`)}
              </View>
            ) : null}
            {node.sub ? (
              <View style={styles.subWrap}>
                {renderDisplayNodes(node.sub, smallStyle, smallStyle, barColorStyle, borderColorStyle, `${key}-sub`)}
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
  const barColorStyle = isUser ? styles.barUser : styles.barAi;
  const borderColorStyle = isUser ? styles.borderUser : styles.borderAi;

  return (
    <View style={[styles.card, isUser ? styles.cardUser : styles.cardAi]}>
      <View style={styles.formulaRow}>
        {renderDisplayNodes(ast, textStyle, smallStyle, barColorStyle, borderColorStyle, 'm')}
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
    backgroundColor: COLORS.textSecondary,
  },
  barUser: {
    backgroundColor: COLORS.textPrimary,
  },
  borderAi: {
    borderColor: COLORS.textSecondary,
  },
  borderUser: {
    borderColor: COLORS.textPrimary,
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
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: -4,
    marginLeft: 1,
  },
  subWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginBottom: -4,
    marginLeft: 1,
  },
});
