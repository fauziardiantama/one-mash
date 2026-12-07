import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Markdown, {
  type ASTNode,
  MarkdownIt,
  type RenderRules,
} from 'react-native-markdown-display';
import {
  CHAT_MARKDOWN_STYLES,
  type ChatMarkdownRole,
  COLORS,
  FONTS,
  RADII,
  SPACING,
} from '../../theme';
import { markdownMathPlugin } from './markdownMathPlugin';

interface ChatMarkdownProps {
  role: ChatMarkdownRole;
  text: string;
}

type CodeBlockNode = ASTNode & { sourceInfo?: string };

const markdownItInstance = MarkdownIt({
  typographer: true,
  linkify: true,
}).use(markdownMathPlugin);

function trimTrailingNewline(content: string): string {
  return content.endsWith('\n') ? content.slice(0, -1) : content;
}

function renderCodeBlock(
  node: CodeBlockNode,
  role: ChatMarkdownRole,
  containerStyle: unknown,
  inheritedStyles: Record<string, unknown> = {},
): ReactNode {
  const content = typeof node.content === 'string' ? trimTrailingNewline(node.content) : '';
  const lang = typeof node.sourceInfo === 'string' ? node.sourceInfo.trim() : '';
  const isUser = role === 'user';

  return (
    <View key={node.key} style={containerStyle as object}>
      {lang ? (
        <Text style={[localStyles.codeLang, isUser ? localStyles.codeLangUser : localStyles.codeLangAi]}>
          {lang}
        </Text>
      ) : null}
      <Text
        style={[
          inheritedStyles,
          localStyles.codeText,
          isUser ? localStyles.codeTextUser : localStyles.codeTextAi,
        ]}>
        {content}
      </Text>
    </View>
  );
}

function renderMathBlock(
  node: ASTNode,
  role: ChatMarkdownRole,
): ReactNode {
  const content = typeof node.content === 'string' ? node.content.trim() : '';
  const isUser = role === 'user';

  return (
    <View
      key={node.key}
      style={[
        localStyles.mathBox,
        isUser ? localStyles.mathBoxUser : localStyles.mathBoxAi,
      ]}>
      <Text style={[localStyles.mathLabel, isUser ? localStyles.codeLangUser : localStyles.codeLangAi]}>
        MATH
      </Text>
      <Text style={[localStyles.mathText, isUser ? localStyles.codeTextUser : localStyles.codeTextAi]}>
        {content}
      </Text>
    </View>
  );
}

function createChatMarkdownRules(role: ChatMarkdownRole): RenderRules {
  return {
    fence: (node, _children, _parentNodes, styles, inheritedStyles = {}) =>
      renderCodeBlock(node as CodeBlockNode, role, styles._VIEW_SAFE_fence, inheritedStyles),
    code_block: (node, _children, _parentNodes, styles, inheritedStyles = {}) =>
      renderCodeBlock(node as CodeBlockNode, role, styles._VIEW_SAFE_code_block, inheritedStyles),
    math_block: (node) => renderMathBlock(node, role),
    paragraph: (node, children, parentNodes, styles) => {
      const siblings = parentNodes[0]?.children;
      const isLast =
        Array.isArray(siblings) && siblings[siblings.length - 1]?.key === node.key;
      return (
        <View
          key={node.key}
          style={[styles._VIEW_SAFE_paragraph, isLast ? localStyles.lastParagraph : null]}>
          {children}
        </View>
      );
    },
  };
}

const CHAT_MARKDOWN_RULES: Record<ChatMarkdownRole, RenderRules> = {
  ai: createChatMarkdownRules('ai'),
  user: createChatMarkdownRules('user'),
};

export default function ChatMarkdown({ role, text }: ChatMarkdownProps) {
  return (
    <Markdown
      markdownit={markdownItInstance}
      style={CHAT_MARKDOWN_STYLES[role]}
      rules={CHAT_MARKDOWN_RULES[role]}>
      {text}
    </Markdown>
  );
}

const localStyles = StyleSheet.create({
  lastParagraph: {
    marginBottom: 0,
  },
  codeLang: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: SPACING.xs,
  },
  codeLangAi: {
    color: COLORS.textMuted,
  },
  codeLangUser: {
    color: COLORS.textSecondary,
  },
  codeText: {
    fontFamily: FONTS.mono,
    fontSize: 13,
    lineHeight: 19,
  },
  codeTextAi: {
    color: COLORS.textSecondary,
  },
  codeTextUser: {
    color: COLORS.textPrimary,
  },
  mathBox: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginVertical: SPACING.xs,
  },
  mathBoxAi: {
    backgroundColor: COLORS.markdownCodeBg,
    borderColor: COLORS.borderMedium,
  },
  mathBoxUser: {
    backgroundColor: COLORS.markdownUserSurface,
    borderColor: COLORS.markdownUserBorder,
  },
  mathLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.6,
    marginBottom: SPACING.xs,
  },
  mathText: {
    fontFamily: FONTS.mono,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
});
