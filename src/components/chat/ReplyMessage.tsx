import { StyleSheet, Text, View } from 'react-native';
import type { ChatMessage, ReplyTarget } from '../../store/types';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import Icon from '../ui/Icon';
import ChatBubble from './ChatBubble';

interface ReplyMessageProps {
  message: ChatMessage;
  onReply?: (target: ReplyTarget) => void;
  isFirst: boolean;
  isLast: boolean;
  defaultAiName?: string;
}

export default function ReplyMessage({
  message,
  onReply,
  isFirst,
  isLast,
  defaultAiName,
}: ReplyMessageProps) {
  const targetId = message.openclawId || message.id;

  if (!message.replyTo) {
    return (
      <ChatBubble
        messageId={targetId}
        role={message.role}
        author={message.author}
        text={message.text}
        isFirst={isFirst}
        isLast={isLast}
        onReply={onReply}
        defaultAiName={defaultAiName}
      />
    );
  }

  const isUser = message.role === 'user';

  return (
    <View style={{ marginBottom: isLast ? SPACING.md : SPACING.xs }}>
      <View style={[styles.labelRow, isUser ? styles.labelRowRight : styles.labelRowLeft]}>
        <Icon name="corner-up-left" size={14} color={COLORS.textMuted} />
        <Text style={styles.label}>
          {isUser ? `Anda membalas ${message.replyTo.author}` : `Membalas ${message.replyTo.author}`}
        </Text>
      </View>
      <View style={[styles.quotedBubble, isUser ? styles.quotedRight : styles.quotedLeft]}>
        <Text style={styles.quotedText} numberOfLines={2}>
          {message.replyTo.text}
        </Text>
      </View>
      <ChatBubble
        messageId={targetId}
        role={message.role}
        author={message.author}
        text={message.text}
        isFirst={isFirst}
        isLast={isLast}
        onReply={onReply}
        defaultAiName={defaultAiName}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  labelRowRight: {
    justifyContent: 'flex-end',
  },
  labelRowLeft: {
    justifyContent: 'flex-start',
    marginLeft: 6,
  },
  label: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: FONTS.regular,
    marginLeft: 6,
  },
  quotedBubble: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    maxWidth: '85%',
    marginBottom: -SPACING.xs,
  },
  quotedRight: {
    alignSelf: 'flex-end',
  },
  quotedLeft: {
    alignSelf: 'flex-start',
  },
  quotedText: {
    color: COLORS.textMuted,
    fontSize: 16,
    fontFamily: FONTS.regular,
  },
});
