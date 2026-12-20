import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  DimensionValue,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { CARD_SHADOW, COLORS } from '../theme';
import { ParisevaIcon, ParisevaIconName } from './ParisevaIcon';

interface SkeletonBlockProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Animated shimmer-like skeleton placeholder block for loading states.
 */
export function SkeletonBlock({
  width = '100%',
  height = 14,
  borderRadius = 8,
  style,
}: SkeletonBlockProps) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        styles.skeletonBase,
        {
          width,
          height,
          borderRadius,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

interface SkeletonCardListProps {
  count?: number;
  compact?: boolean;
}

/**
 * Renders a stack of card-shaped skeleton loaders while catalog or list data loads.
 */
export function SkeletonCardList({ count = 3, compact = false }: SkeletonCardListProps) {
  const items = Array.from({ length: Math.max(1, count) }, (_, idx) => idx);
  return (
    <View style={styles.skeletonList}>
      {items.map((idx) => (
        <View
          key={idx}
          style={[styles.skeletonCard, compact && styles.skeletonCardCompact]}
          accessibilityLabel="Loading placeholder"
        >
          <View style={styles.skeletonRowBetween}>
            <SkeletonBlock width="58%" height={16} />
            <SkeletonBlock width={68} height={22} borderRadius={999} />
          </View>
          <SkeletonBlock width="90%" height={12} style={styles.skeletonLine} />
          <SkeletonBlock width="70%" height={12} style={styles.skeletonLineShort} />
          <View style={styles.skeletonFooter}>
            <SkeletonBlock width={96} height={14} />
            <SkeletonBlock width={104} height={34} borderRadius={10} />
          </View>
        </View>
      ))}
    </View>
  );
}

export type ActionButtonVariant =
  'primary' | 'accent' | 'secondary' | 'success' | 'danger' | 'dangerOutline' | 'ghost';

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: ActionButtonVariant;
  busy?: boolean;
  busyLabel?: string;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}

/**
 * Commercial-grade interactive button with tactile press feedback and inline loading indicator.
 */
export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  busy = false,
  busyLabel,
  disabled = false,
  compact = false,
  style,
  textStyle,
  testID,
}: ActionButtonProps) {
  const isDisabled = disabled || busy;

  const containerVariantStyle =
    variant === 'accent'
      ? styles.btnAccent
      : variant === 'secondary'
        ? styles.btnSecondary
        : variant === 'success'
          ? styles.btnSuccess
          : variant === 'danger'
            ? styles.btnDanger
            : variant === 'dangerOutline'
              ? styles.btnDangerOutline
              : variant === 'ghost'
                ? styles.btnGhost
                : styles.btnPrimary;

  const labelVariantStyle =
    variant === 'secondary'
      ? styles.btnTextDark
      : variant === 'success'
        ? styles.btnTextSuccess
        : variant === 'dangerOutline'
          ? styles.btnTextDanger
          : variant === 'ghost'
            ? styles.btnTextAccent
            : styles.btnTextLight;

  const spinnerColor =
    variant === 'secondary' || variant === 'ghost'
      ? COLORS.primary
      : variant === 'success'
        ? COLORS.successText
        : variant === 'dangerOutline'
          ? COLORS.errorText
          : COLORS.white;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      hitSlop={4}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy }}
      style={({ pressed }) => [
        styles.btnBase,
        compact && styles.btnCompact,
        containerVariantStyle,
        isDisabled && styles.btnDisabled,
        pressed && !isDisabled && styles.btnPressed,
        style,
      ]}
    >
      {busy ? (
        <View style={styles.btnBusyRow}>
          <ActivityIndicator size="small" color={spinnerColor} />
          <Text
            style={[
              styles.btnTextBase,
              compact && styles.btnTextCompact,
              labelVariantStyle,
              textStyle,
            ]}
          >
            {busyLabel ?? label}
          </Text>
        </View>
      ) : (
        <Text
          style={[
            styles.btnTextBase,
            compact && styles.btnTextCompact,
            labelVariantStyle,
            textStyle,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  actionTestID?: string;
  rightSlot?: React.ReactNode;
}

/**
 * Clean section header with optional subtitle and right-aligned action link or slot.
 */
export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onActionPress,
  actionTestID,
  rightSlot,
}: SectionHeaderProps) {
  return (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionHeaderText}>
        <Text style={styles.sectionHeaderTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionHeaderSubtitle}>{subtitle}</Text> : null}
      </View>
      {rightSlot ? (
        <View style={styles.sectionHeaderRight}>{rightSlot}</View>
      ) : actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          hitSlop={6}
          testID={actionTestID}
          style={({ pressed }) => [styles.sectionHeaderRight, pressed && styles.pressedFade]}
        >
          <Text style={styles.sectionHeaderAction}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export type StatusPillTone = 'neutral' | 'accent' | 'success' | 'warn' | 'error' | 'gold' | 'dark';

interface StatusPillProps {
  label: string;
  tone?: StatusPillTone;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Compact pill badge for booking status, partner tier, verified check, and highlights.
 */
export function StatusPill({ label, tone = 'neutral', testID, style }: StatusPillProps) {
  const pillTone =
    tone === 'accent'
      ? styles.pillAccent
      : tone === 'success'
        ? styles.pillSuccess
        : tone === 'warn'
          ? styles.pillWarn
          : tone === 'error'
            ? styles.pillError
            : tone === 'gold'
              ? styles.pillGold
              : tone === 'dark'
                ? styles.pillDark
                : styles.pillNeutral;

  const textTone =
    tone === 'accent'
      ? styles.pillTextAccent
      : tone === 'success'
        ? styles.pillTextSuccess
        : tone === 'warn'
          ? styles.pillTextWarn
          : tone === 'error'
            ? styles.pillTextError
            : tone === 'gold'
              ? styles.pillTextGold
              : tone === 'dark'
                ? styles.pillTextDark
                : styles.pillTextNeutral;

  return (
    <View style={[styles.pillBase, pillTone, style]}>
      <Text style={[styles.pillTextBase, textTone]} testID={testID}>
        {label}
      </Text>
    </View>
  );
}

interface EmptyStateCardProps {
  icon?: string;
  iconName?: ParisevaIconName;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  actionTestID?: string;
}

/**
 * Clean centered empty-state card with optional primary CTA.
 */
export function EmptyStateCard({
  icon = '✦',
  iconName,
  title,
  subtitle,
  actionLabel,
  onActionPress,
  actionTestID,
}: EmptyStateCardProps) {
  return (
    <View style={styles.emptyCard}>
      <View style={styles.emptyIconCircle}>
        {iconName ? (
          <ParisevaIcon name={iconName} size={24} />
        ) : (
          <Text style={styles.emptyIconText}>{icon}</Text>
        )}
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
      {actionLabel && onActionPress ? (
        <ActionButton
          label={actionLabel}
          onPress={onActionPress}
          variant="primary"
          testID={actionTestID}
          style={styles.emptyButton}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonBase: {
    backgroundColor: COLORS.skeletonBase,
  },
  skeletonList: {
    gap: 10,
  },
  skeletonCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    padding: 14,
  },
  skeletonCardCompact: {
    padding: 12,
  },
  skeletonRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  skeletonLine: {
    marginBottom: 6,
  },
  skeletonLineShort: {
    marginBottom: 12,
  },
  skeletonFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  btnBase: {
    minHeight: 44,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCompact: {
    minHeight: 36,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  btnPrimary: {
    backgroundColor: COLORS.accent,
  },
  btnAccent: {
    backgroundColor: COLORS.primary,
  },
  btnSecondary: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  btnSuccess: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
  },
  btnDanger: {
    backgroundColor: COLORS.danger,
  },
  btnDangerOutline: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
  },
  btnGhost: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  btnPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  btnBusyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnTextBase: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  btnTextCompact: {
    fontSize: 13,
  },
  btnTextLight: {
    color: COLORS.white,
  },
  btnTextDark: {
    color: COLORS.text,
  },
  btnTextSuccess: {
    color: COLORS.successText,
  },
  btnTextDanger: {
    color: COLORS.errorText,
  },
  btnTextAccent: {
    color: COLORS.accent,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  sectionHeaderText: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 140,
    gap: 2,
  },
  sectionHeaderRight: {
    flexShrink: 1,
    maxWidth: '100%',
  },
  sectionHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: -0.2,
  },
  sectionHeaderSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  sectionHeaderAction: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.accent,
  },
  pressedFade: {
    opacity: 0.7,
  },
  pillBase: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexShrink: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillNeutral: {
    backgroundColor: COLORS.surfaceAlt,
    borderColor: COLORS.border,
  },
  pillAccent: {
    backgroundColor: COLORS.accentBadge,
    borderColor: '#FFD4BC',
  },
  pillSuccess: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  pillWarn: {
    backgroundColor: COLORS.warnBg,
    borderColor: COLORS.warnBorder,
  },
  pillError: {
    backgroundColor: COLORS.errorBg,
    borderColor: COLORS.errorBorder,
  },
  pillGold: {
    backgroundColor: COLORS.goldBg,
    borderColor: COLORS.goldBorder,
  },
  pillDark: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  pillTextBase: {
    fontSize: 11,
    fontWeight: '700',
  },
  pillTextNeutral: {
    color: COLORS.textSecondary,
  },
  pillTextAccent: {
    color: COLORS.accentDark,
  },
  pillTextSuccess: {
    color: COLORS.successText,
  },
  pillTextWarn: {
    color: COLORS.warnText,
  },
  pillTextError: {
    color: COLORS.errorText,
  },
  pillTextGold: {
    color: COLORS.goldText,
  },
  pillTextDark: {
    color: COLORS.white,
  },
  emptyCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    ...CARD_SHADOW,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBadge,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyIconText: {
    fontSize: 20,
    color: COLORS.accent,
    fontWeight: '700',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
    textAlign: 'center',
    maxWidth: 360,
    marginBottom: 16,
  },
  emptyButton: {
    minWidth: 160,
  },
});
