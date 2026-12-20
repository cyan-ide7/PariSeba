import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { PARTNER_COLORS } from '../styles';
import { ParisevaIcon, ParisevaIconName } from './ParisevaIcon';

export type ActionButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'ghost';
export type ActionButtonSize = 'sm' | 'md';

export interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  loading?: boolean;
  disabled?: boolean;
  icon?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
  accessibilityLabel?: string;
}

const BUTTON_VARIANT_STYLES: Record<
  ActionButtonVariant,
  { container: ViewStyle; pressed: ViewStyle; text: TextStyle; spinnerColor: string }
> = {
  primary: {
    container: { backgroundColor: PARTNER_COLORS.primary, borderColor: PARTNER_COLORS.primary },
    pressed: { backgroundColor: PARTNER_COLORS.primaryDark },
    text: { color: '#ffffff' },
    spinnerColor: '#ffffff',
  },
  secondary: {
    container: { backgroundColor: PARTNER_COLORS.canvas, borderColor: PARTNER_COLORS.borderStrong },
    pressed: { backgroundColor: PARTNER_COLORS.border },
    text: { color: PARTNER_COLORS.ink },
    spinnerColor: PARTNER_COLORS.primary,
  },
  success: {
    container: { backgroundColor: PARTNER_COLORS.emerald, borderColor: PARTNER_COLORS.emerald },
    pressed: { backgroundColor: PARTNER_COLORS.emeraldDark },
    text: { color: '#ffffff' },
    spinnerColor: '#ffffff',
  },
  danger: {
    container: { backgroundColor: PARTNER_COLORS.danger, borderColor: PARTNER_COLORS.danger },
    pressed: { backgroundColor: PARTNER_COLORS.dangerDark },
    text: { color: '#ffffff' },
    spinnerColor: '#ffffff',
  },
  ghost: {
    container: { backgroundColor: 'transparent', borderColor: 'transparent' },
    pressed: { backgroundColor: PARTNER_COLORS.primarySoft },
    text: { color: PARTNER_COLORS.primary },
    spinnerColor: PARTNER_COLORS.primary,
  },
};

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  style,
  textStyle,
  testID,
  accessibilityLabel,
}: ActionButtonProps) {
  const palette = BUTTON_VARIANT_STYLES[variant];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        uiStyles.buttonBase,
        size === 'sm' ? uiStyles.buttonSm : uiStyles.buttonMd,
        palette.container,
        pressed && !isDisabled ? [palette.pressed, uiStyles.buttonPressed] : null,
        isDisabled ? uiStyles.buttonDisabled : null,
        style,
      ]}
    >
      <View style={uiStyles.buttonInner}>
        {loading ? (
          <ActivityIndicator size="small" color={palette.spinnerColor} />
        ) : icon ? (
          <Text
            style={[uiStyles.buttonTextBase, size === 'sm' && uiStyles.buttonTextSm, palette.text]}
          >
            {icon}
          </Text>
        ) : null}
        <Text
          style={[
            uiStyles.buttonTextBase,
            size === 'sm' && uiStyles.buttonTextSm,
            palette.text,
            textStyle,
          ]}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export type StatusPillTone = 'neutral' | 'success' | 'warning' | 'danger' | 'primary';

export interface StatusPillProps {
  label: string;
  tone?: StatusPillTone;
  showDot?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const PILL_TONE_STYLES: Record<
  StatusPillTone,
  { bg: string; border: string; text: string; dot: string }
> = {
  neutral: {
    bg: PARTNER_COLORS.canvas,
    border: PARTNER_COLORS.borderStrong,
    text: PARTNER_COLORS.inkSecondary,
    dot: PARTNER_COLORS.inkMuted,
  },
  success: {
    bg: PARTNER_COLORS.emeraldTint,
    border: PARTNER_COLORS.emeraldBorder,
    text: PARTNER_COLORS.emeraldDark,
    dot: PARTNER_COLORS.emerald,
  },
  warning: {
    bg: PARTNER_COLORS.amberTint,
    border: PARTNER_COLORS.amberBorder,
    text: PARTNER_COLORS.amberDark,
    dot: PARTNER_COLORS.amber,
  },
  danger: {
    bg: PARTNER_COLORS.dangerTint,
    border: PARTNER_COLORS.dangerBorder,
    text: PARTNER_COLORS.dangerDark,
    dot: PARTNER_COLORS.danger,
  },
  primary: {
    bg: PARTNER_COLORS.primaryTint,
    border: '#ddd6fe',
    text: PARTNER_COLORS.primary,
    dot: PARTNER_COLORS.primary,
  },
};

export function StatusPill({
  label,
  tone = 'neutral',
  showDot = false,
  compact = false,
  style,
  testID,
}: StatusPillProps) {
  const colors = PILL_TONE_STYLES[tone];
  return (
    <View
      style={[
        uiStyles.pillBase,
        compact && uiStyles.pillCompact,
        { backgroundColor: colors.bg, borderColor: colors.border },
        style,
      ]}
      testID={testID}
    >
      {showDot ? <View style={[uiStyles.pillDot, { backgroundColor: colors.dot }]} /> : null}
      <Text
        style={[uiStyles.pillText, compact && uiStyles.pillTextCompact, { color: colors.text }]}
      >
        {label}
      </Text>
    </View>
  );
}

export type MetricTone = 'default' | 'primary' | 'success' | 'danger';

export interface StatMetricCardProps {
  label: string;
  value: string | number;
  tone?: MetricTone;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function StatMetricCard({
  label,
  value,
  tone = 'default',
  subtitle,
  style,
  testID,
}: StatMetricCardProps) {
  const valueColor =
    tone === 'success'
      ? PARTNER_COLORS.emeraldDark
      : tone === 'danger'
        ? PARTNER_COLORS.dangerDark
        : tone === 'primary'
          ? PARTNER_COLORS.primary
          : PARTNER_COLORS.ink;

  const cardBg =
    tone === 'success'
      ? PARTNER_COLORS.emeraldTint
      : tone === 'primary'
        ? PARTNER_COLORS.primarySoft
        : PARTNER_COLORS.surfaceMuted;

  const cardBorder =
    tone === 'success'
      ? PARTNER_COLORS.emeraldBorder
      : tone === 'primary'
        ? '#FFD4BC'
        : PARTNER_COLORS.border;

  return (
    <View
      style={[uiStyles.statCard, { backgroundColor: cardBg, borderColor: cardBorder }, style]}
      testID={testID}
    >
      <Text style={uiStyles.statLabel} numberOfLines={2}>
        {label}
      </Text>
      <Text
        style={[uiStyles.statValue, { color: valueColor }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {value}
      </Text>
      {subtitle ? (
        <Text style={uiStyles.statSubtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export interface SkeletonCardListProps {
  count?: number;
  compact?: boolean;
  testID?: string;
}

export function SkeletonCardList({ count = 3, compact = false, testID }: SkeletonCardListProps) {
  const items = Array.from({ length: count }, (_, idx) => idx);
  return (
    <View style={uiStyles.skeletonList} testID={testID ?? 'skeleton-loader'}>
      {items.map((idx) => (
        <View key={idx} style={[uiStyles.skeletonCard, compact && uiStyles.skeletonCardCompact]}>
          <View style={uiStyles.skeletonTopRow}>
            <View style={[uiStyles.skeletonBar, { width: '58%', height: 14 }]} />
            <View style={[uiStyles.skeletonBar, { width: 68, height: 22, borderRadius: 999 }]} />
          </View>
          <View style={[uiStyles.skeletonBar, { width: '82%', height: 11, marginTop: 10 }]} />
          <View style={[uiStyles.skeletonBar, { width: '44%', height: 11, marginTop: 6 }]} />
          <View style={uiStyles.skeletonFooterRow}>
            <View style={[uiStyles.skeletonBar, { flex: 1, height: 36, borderRadius: 10 }]} />
            <View style={[uiStyles.skeletonBar, { width: 88, height: 36, borderRadius: 10 }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export interface EmptyStateCardProps {
  icon?: string;
  iconName?: ParisevaIconName;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  testID?: string;
}

export function EmptyStateCard({
  icon = '✨',
  iconName,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  testID,
}: EmptyStateCardProps) {
  return (
    <View style={uiStyles.emptyCard} testID={testID}>
      <View style={uiStyles.emptyIconCircle}>
        {iconName ? (
          <ParisevaIcon name={iconName} size={22} />
        ) : (
          <Text style={uiStyles.emptyIconText}>{icon}</Text>
        )}
      </View>
      <Text style={uiStyles.emptyTitle}>{title}</Text>
      <Text style={uiStyles.emptyDescription}>{description}</Text>
      {actionLabel && onAction ? (
        <View style={uiStyles.emptyActions}>
          <ActionButton label={actionLabel} onPress={onAction} variant="primary" />
          {secondaryActionLabel && onSecondaryAction ? (
            <ActionButton
              label={secondaryActionLabel}
              onPress={onSecondaryAction}
              variant="secondary"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const uiStyles = StyleSheet.create({
  buttonBase: {
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonMd: {
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  buttonSm: {
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 10,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonTextBase: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  buttonTextSm: {
    fontSize: 12,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  buttonDisabled: {
    opacity: 0.55,
  },

  pillBase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexShrink: 1,
  },
  pillCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 4,
  },
  pillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    flexShrink: 0,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  pillTextCompact: {
    fontSize: 10,
  },

  statCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: PARTNER_COLORS.inkMuted,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
  },
  statSubtitle: {
    fontSize: 11,
    color: PARTNER_COLORS.inkMuted,
    marginTop: 2,
  },

  skeletonList: {
    gap: 12,
  },
  skeletonCard: {
    backgroundColor: PARTNER_COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PARTNER_COLORS.border,
    padding: 16,
  },
  skeletonCardCompact: {
    padding: 12,
  },
  skeletonTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  skeletonBar: {
    backgroundColor: '#e2e8f0',
    borderRadius: 6,
  },
  skeletonFooterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },

  emptyCard: {
    backgroundColor: PARTNER_COLORS.surfaceMuted,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PARTNER_COLORS.border,
    padding: 22,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PARTNER_COLORS.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyIconText: {
    fontSize: 20,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: PARTNER_COLORS.ink,
    textAlign: 'center',
    marginBottom: 4,
  },
  emptyDescription: {
    fontSize: 13,
    color: PARTNER_COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyActions: {
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
});
