import type { TextStyle, ViewStyle } from 'react-native';
import { COLORS } from './colors';
import { FONTS } from './typography';

export type ChatMarkdownRole = 'ai' | 'user';
export type ChatMarkdownStyle = Record<string, ViewStyle | TextStyle>;

export function createChatMarkdownStyle(role: ChatMarkdownRole): ChatMarkdownStyle {
  const isUser = role === 'user';
  const borderCol = isUser ? COLORS.markdownUserBorder : COLORS.borderMedium;
  const codeBg = isUser ? COLORS.markdownUserSurface : COLORS.markdownCodeBg;
  const inlineCodeBg = isUser ? COLORS.markdownUserSurface : COLORS.markdownInlineCodeBg;
  const quoteBg = isUser ? COLORS.markdownUserSurfaceSoft : COLORS.markdownBlockquoteBg;
  const tableHeaderBg = isUser ? COLORS.markdownUserSurface : COLORS.markdownTableHeaderBg;
  const secondaryText = isUser ? COLORS.textPrimary : COLORS.textSecondary;
  const mutedText = isUser ? COLORS.textPrimary : COLORS.textSoft;

  return {
    // -------------------------------------------------------------------------
    // Base cascade (leave `text` & `textgroup` empty so child styles inherit)
    // -------------------------------------------------------------------------
    body: {
      color: COLORS.textPrimary,
      fontSize: 15,
      lineHeight: 22,
      fontFamily: FONTS.regular,
    },
    text: {},
    textgroup: {},
    paragraph: {
      marginTop: 0,
      marginBottom: 8,
    },

    // -------------------------------------------------------------------------
    // Headings
    // -------------------------------------------------------------------------
    heading1: {
      fontSize: 22,
      lineHeight: 28,
      fontFamily: FONTS.bold,
      marginTop: 10,
      marginBottom: 6,
      paddingBottom: 4,
      borderBottomWidth: 1,
      borderColor: borderCol,
    },
    heading2: {
      fontSize: 19,
      lineHeight: 25,
      fontFamily: FONTS.bold,
      marginTop: 10,
      marginBottom: 4,
      paddingBottom: 3,
      borderBottomWidth: 1,
      borderColor: borderCol,
    },
    heading3: {
      fontSize: 17,
      lineHeight: 23,
      fontFamily: FONTS.bold,
      marginTop: 8,
      marginBottom: 4,
    },
    heading4: {
      fontSize: 15,
      lineHeight: 21,
      fontFamily: FONTS.bold,
      marginTop: 6,
      marginBottom: 2,
    },
    heading5: {
      fontSize: 14,
      lineHeight: 20,
      fontFamily: FONTS.medium,
      marginTop: 6,
      marginBottom: 2,
    },
    heading6: {
      fontSize: 13,
      lineHeight: 19,
      fontFamily: FONTS.medium,
      color: mutedText,
      marginTop: 4,
      marginBottom: 2,
    },

    // -------------------------------------------------------------------------
    // Emphasis & Links
    // -------------------------------------------------------------------------
    strong: {
      fontFamily: FONTS.bold,
      fontWeight: 'bold',
    },
    em: {
      fontStyle: 'italic',
    },
    s: {
      textDecorationLine: 'line-through',
      color: isUser ? COLORS.textSecondary : COLORS.textSoft,
    },
    link: {
      color: isUser ? COLORS.textPrimary : COLORS.statusInfo,
      textDecorationLine: 'underline',
    },

    // -------------------------------------------------------------------------
    // Code (inline, indented block, fenced block)
    // -------------------------------------------------------------------------
    code_inline: {
      backgroundColor: inlineCodeBg,
      borderWidth: 1,
      borderColor: borderCol,
      borderRadius: 5,
      padding: 0,
      paddingHorizontal: 5,
      paddingVertical: 1,
      fontFamily: FONTS.mono,
      fontSize: 13,
      color: secondaryText,
    },
    code_block: {
      backgroundColor: codeBg,
      borderWidth: 1,
      borderColor: borderCol,
      borderRadius: 8,
      padding: 10,
      marginVertical: 6,
      fontFamily: FONTS.mono,
      fontSize: 13,
      lineHeight: 19,
      color: secondaryText,
    },
    fence: {
      backgroundColor: codeBg,
      borderWidth: 1,
      borderColor: borderCol,
      borderRadius: 8,
      padding: 10,
      marginVertical: 6,
      fontFamily: FONTS.mono,
      fontSize: 13,
      lineHeight: 19,
      color: secondaryText,
    },

    // -------------------------------------------------------------------------
    // Blockquote & Horizontal Rule
    // -------------------------------------------------------------------------
    blockquote: {
      backgroundColor: quoteBg,
      borderLeftWidth: 3,
      borderColor: isUser ? COLORS.textPrimary : COLORS.brandPinkSoft,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      marginLeft: 0,
      marginVertical: 6,
    },
    hr: {
      backgroundColor: isUser ? COLORS.markdownUserBorder : COLORS.divider,
      height: 1,
      marginVertical: 10,
    },

    // -------------------------------------------------------------------------
    // Lists
    // -------------------------------------------------------------------------
    bullet_list: {
      marginVertical: 4,
    },
    ordered_list: {
      marginVertical: 4,
    },
    list_item: {
      flexDirection: 'row',
      justifyContent: 'flex-start',
      marginBottom: 3,
    },
    bullet_list_icon: {
      color: mutedText,
      marginLeft: 4,
      marginRight: 8,
      fontSize: 15,
      lineHeight: 22,
    },
    ordered_list_icon: {
      color: mutedText,
      fontFamily: FONTS.medium,
      marginLeft: 4,
      marginRight: 8,
      fontSize: 14,
      lineHeight: 22,
    },
    bullet_list_content: {
      flex: 1,
    },
    ordered_list_content: {
      flex: 1,
    },

    // -------------------------------------------------------------------------
    // Tables
    // -------------------------------------------------------------------------
    table: {
      borderWidth: 1,
      borderColor: borderCol,
      borderRadius: 8,
      overflow: 'hidden',
      marginVertical: 6,
    },
    thead: {
      backgroundColor: tableHeaderBg,
    },
    tr: {
      borderBottomWidth: 1,
      borderColor: borderCol,
      flexDirection: 'row',
    },
    th: {
      flex: 1,
      paddingHorizontal: 8,
      paddingVertical: 6,
      fontFamily: FONTS.bold,
      fontSize: 13,
      lineHeight: 18,
      color: COLORS.textPrimary,
    },
    td: {
      flex: 1,
      paddingHorizontal: 8,
      paddingVertical: 6,
      fontSize: 13,
      lineHeight: 18,
      color: secondaryText,
    },
  };
}

export const CHAT_MARKDOWN_STYLES: Record<ChatMarkdownRole, ChatMarkdownStyle> = {
  ai: createChatMarkdownStyle('ai'),
  user: createChatMarkdownStyle('user'),
};

export const CHAT_MARKDOWN_STYLE = CHAT_MARKDOWN_STYLES.ai;
