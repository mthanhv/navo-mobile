import { Children, Fragment, isValidElement, useEffect, useMemo, useState, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator, Animated, FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type ViewStyle,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../lib/i18n";
import { editNumber, groupNumber, numberMarks, type TypedNumber } from "../lib/numberInput";
import { errorMessage } from "../lib/errors";
import { formatDate, parseDayInput, todayISO } from "../lib/format";
import { fold } from "../lib/search";
import type { Flag } from "../lib/types";

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Design tokens. Colours follow the web app's roles (navo/src/styles/index.css) so both apps read as
 * one product; type is a fixed scale with ≥16 px body text for phones used outdoors (Lova Driver).
 */
export const colors = {
  primary: "#2459D9", primaryDark: "#1C47B4", primaryLight: "#EDF2FE", primaryLine: "#C9D8FB", primarySoft: "#8FADF3",
  hero: "#0B1B33", heroMuted: "#B9D1F5", heroAlert: "#FDA29B", heroSurface: "rgba(255,255,255,0.10)",
  text: "#101828", textSecondary: "#344054", muted: "#667085", subtle: "#98A2B3",
  border: "#E4E7EC", divider: "#F0F2F5", borderStrong: "#CDD2DA", inputBorder: "#CDD2DA", track: "#EAECF0",
  background: "#F2F4F7", card: "#FFFFFF", onPrimary: "#FFFFFF", overlay: "rgba(16,24,40,0.45)", shadow: "#101828",
  danger: "#B42318", dangerLight: "#FEF3F2", warning: "#B54708", warningLight: "#FFFAEB", success: "#067647", successLight: "#ECFDF3",
  ai: "#5925DC", aiLight: "#F4F3FF",
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;
/** caption: timestamps and fine print · small: meta lines · body: reading text · lead: row titles. */
export const font = { caption: 13, small: 14, body: 16, lead: 17, title: 20, headline: 24, display: 28 } as const;

const shadowCard = { shadowColor: colors.shadow, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 } as const;

/* ───────────────────────── Layout ───────────────────────── */

/** A scrolling screen. `header` stays above the scroll; `footer` is a fixed action bar; `fab` leaves room for a floating button. */
export function Screen({ children, refreshing, onRefresh, header, footer, fab, topInset = true }: {
  children: ReactNode; refreshing?: boolean; onRefresh?: () => void; header?: ReactNode; footer?: ReactNode; fab?: boolean; topInset?: boolean;
}) {
  return (
    <SafeAreaView edges={[...(topInset ? ["top" as const] : []), ...(footer ? ["bottom" as const] : [])]} style={{ flex: 1, backgroundColor: colors.background }}>
      {header}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: fab ? 104 : space.xxl }}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}>
        {children}
      </ScrollView>
      {footer && <ActionBar>{footer}</ActionBar>}
    </SafeAreaView>
  );
}

/** A form screen: header, fields that move above the keyboard, and the save button fixed at the bottom. */
export function FormScreen({ header, footer, children }: { header: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "bottom"]}>
      {header}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer && <ActionBar>{footer}</ActionBar>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** The fixed bar at the bottom of a form: one or two buttons side by side. */
export function ActionBar({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.actionBar}>
      {items.map((c, i) => <View key={i} style={{ flex: 1 }}>{c}</View>)}
    </View>
  );
}

export function Card({ children, style, flush }: { children: ReactNode; style?: ViewStyle; flush?: boolean }) {
  return <View style={[styles.card, flush && { padding: 0, gap: 0, overflow: "hidden" }, style]}>{children}</View>;
}

/** A card whose children are rows separated by hairlines (settings, task lists, short lists). */
export function ListGroup({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const items = Children.toArray(children).filter((c) => isValidElement(c));
  return (
    <Card flush style={style}>
      {items.map((c, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg }} />}
          {c}
        </Fragment>
      ))}
    </Card>
  );
}

/* ───────────────────────── Headers ───────────────────────── */

export function IconButton({ icon, label, onPress, color = colors.primary, size = 24, testID, filled }: {
  icon: IconName; label: string; onPress: () => void; color?: string; size?: number; testID?: string; filled?: boolean;
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [styles.iconButton, filled && { backgroundColor: colors.primaryLight }, pressed && { backgroundColor: colors.divider }]}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

/** A pushed screen's top bar: back, title (and a line under it), actions on the right. */
export function AppHeader({ title, subtitle, backLabel, onBack, right, backTestID, children }: {
  title: string; subtitle?: string; backLabel: string; onBack: () => void; right?: ReactNode; backTestID?: string; children?: ReactNode;
}) {
  return (
    <View style={styles.appHeader}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 52 }}>
        <IconButton testID={backTestID} icon="chevron-back" label={backLabel} onPress={onBack} size={26} />
        <View style={{ flex: 1, paddingHorizontal: space.xs }}>
          <Text accessibilityRole="header" numberOfLines={1} style={{ fontSize: font.lead, fontWeight: "700", color: colors.text }}>{title}</Text>
          {!!subtitle && <Text numberOfLines={1} style={{ fontSize: font.caption, color: colors.muted }}>{subtitle}</Text>}
        </View>
        {right && <View style={{ flexDirection: "row", alignItems: "center" }}>{right}</View>}
      </View>
      {children && <View style={{ paddingHorizontal: space.md, paddingBottom: space.md, gap: space.md }}>{children}</View>}
    </View>
  );
}

/** Kept for existing screens: the AppHeader without a subtitle. */
export function BackHeader(props: { title: string; backLabel: string; onBack: () => void; right?: ReactNode; backTestID?: string }) {
  return <AppHeader {...props} />;
}

/** A tab's own title: large, on the page background, with optional actions and controls under it. */
export function PageHeader({ title, subtitle, right, children }: { title: string; subtitle?: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.sm, gap: space.md, backgroundColor: colors.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontSize: font.display, fontWeight: "800", color: colors.text, letterSpacing: -0.3 }}>{title}</Text>
          {!!subtitle && <Text style={{ fontSize: font.small, color: colors.muted }}>{subtitle}</Text>}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** A section title in a scrolling page, with a count and an optional link on the right. */
export function SectionHeader({ title, count, tone = "gray", action }: { title: string; count?: number; tone?: Tone; action?: { label: string; onPress: () => void; testID?: string } }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.sm, minHeight: 32 }}>
      <Text accessibilityRole="header" style={{ fontSize: font.lead, fontWeight: "700", color: colors.text }}>{title}</Text>
      {count !== undefined && <CountBadge count={count} tone={count > 0 ? tone : "gray"} />}
      <View style={{ flex: 1 }} />
      {action && (
        <Pressable testID={action.testID} accessibilityRole="link" onPress={action.onPress} hitSlop={8} style={{ minHeight: 44, justifyContent: "center", flexDirection: "row", alignItems: "center", gap: 2 }}>
          <Text style={{ color: colors.primary, fontWeight: "600", fontSize: font.small }}>{action.label}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </Pressable>
      )}
    </View>
  );
}

export function CountBadge({ count, tone = "gray" }: { count: number; tone?: Tone }) {
  const [bg, fg] = TONE[tone];
  return (
    <View style={{ minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: radius.pill, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: font.caption, fontWeight: "700", color: fg }}>{count}</Text>
    </View>
  );
}

/** Kept for in-content headings (cards, forms). */
export function Title({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

export function Body({ children, muted, bold, size = font.body, numberOfLines }: { children: ReactNode; muted?: boolean; bold?: boolean; size?: number; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={{ fontSize: size, lineHeight: Math.round(size * 1.4), color: muted ? colors.muted : colors.text, fontWeight: bold ? "700" : "400" }}>{children}</Text>;
}

/** A small grey line (meta data under a title). */
export function Meta({ children, tone, numberOfLines }: { children: ReactNode; tone?: "danger" | "warning" | "success" | "primary"; numberOfLines?: number }) {
  const color = tone === "danger" ? colors.danger : tone === "warning" ? colors.warning : tone === "success" ? colors.success : tone === "primary" ? colors.primary : colors.muted;
  return <Text numberOfLines={numberOfLines} style={{ fontSize: font.small, lineHeight: 20, color, fontWeight: tone ? "600" : "400" }}>{children}</Text>;
}

/* ───────────────────────── Status ───────────────────────── */

export type Tone = "red" | "amber" | "blue" | "green" | "gray" | "violet";
const TONE: Record<Tone, [string, string]> = {
  red: [colors.dangerLight, colors.danger], amber: [colors.warningLight, colors.warning], blue: [colors.primaryLight, colors.primary],
  green: [colors.successLight, colors.success], gray: [colors.track, colors.textSecondary], violet: [colors.aiLight, colors.ai],
};
export const toneColors = (tone: Tone) => TONE[tone];

/** Status label: always icon + text where it carries meaning (never colour alone). */
export function Pill({ tone, children, dashed, icon }: { tone: Tone; children: ReactNode; dashed?: boolean; icon?: IconName }) {
  const [bg, fg] = TONE[tone];
  const ink = dashed ? colors.textSecondary : fg;
  return (
    <View style={[styles.pill, dashed ? { backgroundColor: colors.card, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.subtle } : { backgroundColor: bg }]}>
      {icon && <Ionicons name={icon} size={14} color={ink} />}
      <Text style={{ color: ink, fontWeight: "600", fontSize: font.caption }}>{children}</Text>
    </View>
  );
}

const SEV: Record<Flag["severity"], Tone> = { critical: "red", warning: "amber", info: "gray", done: "green" };
const SEV_ICON: Record<Flag["severity"], IconName> = { critical: "alert-circle", warning: "warning", info: "information-circle", done: "checkmark-circle" };
export const flagTone = (f?: Flag | null): Tone => (f ? SEV[f.severity] : "blue");
export const flagIcon = (f?: Flag | null): IconName => (f ? SEV_ICON[f.severity] : "checkmark-circle-outline");

export function FlagPill({ flag }: { flag?: Flag }) {
  const { t } = useT();
  if (!flag) return <Pill tone="blue" icon="checkmark-circle-outline">{t("flags.on_track")}</Pill>;
  return <Pill tone={SEV[flag.severity]} icon={SEV_ICON[flag.severity]}>{t(`flags.${flag.code}`)}</Pill>;
}

/** A coloured text line with its icon (a reason under a row title). */
export function StatusLine({ tone, icon, children }: { tone: Tone; icon: IconName; children: ReactNode }) {
  const fg = TONE[tone][1];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons name={icon} size={16} color={fg} />
      <Text style={{ flex: 1, color: fg, fontSize: font.small, fontWeight: "600" }}>{children}</Text>
    </View>
  );
}

type BannerTone = "amber" | "red" | "green" | "blue";
const BANNER_ICON: Record<BannerTone, IconName> = { amber: "alert-circle-outline", red: "alert-circle-outline", green: "checkmark-circle-outline", blue: "information-circle-outline" };

/** A message in the page: offline, saved, sent, refused. Optional title and one action. */
type BannerAction = { label: string; onPress: () => void; busy?: boolean; testID?: string };
export function Banner({ tone, title, children, icon, action, secondaryAction, testID }: {
  tone: BannerTone; title?: string; children?: ReactNode; icon?: IconName; testID?: string; action?: BannerAction; secondaryAction?: BannerAction;
}) {
  const [bg, fg] = TONE[tone];
  return (
    <View testID={testID} accessibilityRole="alert" style={[styles.banner, { backgroundColor: bg }]}>
      <View style={{ flexDirection: "row", gap: space.sm, alignItems: title ? "flex-start" : "center" }}>
        <Ionicons name={icon ?? BANNER_ICON[tone]} size={20} color={fg} style={title ? { marginTop: 1 } : undefined} />
        <View style={{ flex: 1, gap: 2 }}>
          {title && <Text style={{ color: fg, fontSize: font.body, fontWeight: "700" }}>{title}</Text>}
          {children != null && children !== false && <Text style={{ color: title ? colors.textSecondary : fg, fontSize: font.small, lineHeight: 20 }}>{children}</Text>}
        </View>
      </View>
      {(action || secondaryAction) && (
        <View style={{ flexDirection: "row", gap: space.sm }}>
          {secondaryAction && <View style={{ flex: 1 }}><Button label={secondaryAction.label} onPress={secondaryAction.onPress} busy={secondaryAction.busy} testID={secondaryAction.testID} tone="outline" size="sm" /></View>}
          {action && <View style={{ flex: 1 }}><Button label={action.label} onPress={action.onPress} busy={action.busy} testID={action.testID} tone="outline" size="sm" /></View>}
        </View>
      )}
    </View>
  );
}

/** Timestamp/offline/error state shared by all data screens, including retained data. */
export function DataFreshness({ data, error, fetchedAt, offline, onRetry, hideTime }: {
  data: unknown; error: unknown; fetchedAt: Date | null; offline: boolean; onRetry: () => void; hideTime?: boolean;
}) {
  const { t, lang } = useT();
  const time = fetchedAt?.toLocaleString(lang === "vi" ? "vi-VN" : "en-GB") ?? "";
  return <>
    {offline && <Banner tone="amber" icon="cloud-offline-outline" action={{ label: t("common.retry"), onPress: onRetry }}>{data != null ? t("mobile.offline", { time }) : t("mobile.offlineNoData")}</Banner>}
    {error != null && !offline && <ErrorBox error={error} onRetry={onRetry} />}
    {!hideTime && !offline && data != null && fetchedAt && (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Ionicons name="time-outline" size={14} color={colors.subtle} />
        <Text style={{ fontSize: font.caption, color: colors.muted }}>{t("common.asOf", { time })}</Text>
      </View>
    )}
  </>;
}

export function Loading() {
  return <View style={{ padding: space.xxl, alignItems: "center" }}><ActivityIndicator color={colors.primary} /></View>;
}

/** Grey placeholder rows while a list loads for the first time. */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  const [pulse] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const { t } = useT();
  const bar = (w: ViewStyle["width"], h = 12) => <View style={{ width: w, height: h, borderRadius: 6, backgroundColor: colors.track }} />;
  return (
    <Animated.View accessible accessibilityLabel={t("common.loading")} accessibilityRole="progressbar" style={{ opacity: pulse, gap: space.md }}>
      {Array.from({ length: rows }, (_, i) => (
        <Card key={i}>{bar("55%", 16)}{bar("85%")}{bar("40%")}</Card>
      ))}
    </Animated.View>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useT();
  return <Banner tone="red" action={{ label: t("common.retry"), onPress: onRetry }}>{errorMessage(t, error)}</Banner>;
}

/** Nothing to show: an icon, what that means, and what to do next. */
export function EmptyState({ icon = "file-tray-outline", title, hint, action, compact }: {
  icon?: IconName; title: string; hint?: string; compact?: boolean; action?: { label: string; onPress: () => void; testID?: string };
}) {
  return (
    <View style={{ alignItems: "center", paddingVertical: compact ? space.lg : space.xl + space.sm, paddingHorizontal: space.lg, gap: space.sm, backgroundColor: colors.card, borderRadius: radius.lg }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={26} color={colors.subtle} />
      </View>
      <Text style={{ fontSize: font.body, fontWeight: "600", color: colors.text, textAlign: "center" }}>{title}</Text>
      {hint && <Text style={{ fontSize: font.small, color: colors.muted, textAlign: "center", lineHeight: 20 }}>{hint}</Text>}
      {action && <View style={{ marginTop: space.xs, alignSelf: "stretch" }}><Button label={action.label} onPress={action.onPress} testID={action.testID} tone="outline" /></View>}
    </View>
  );
}

/* ───────────────────────── Actions ───────────────────────── */

export function Button({ label, onPress, tone = "primary", busy, disabled, icon, testID, size = "md" }: {
  label: string; onPress: () => void; tone?: "primary" | "outline" | "ghost" | "danger"; busy?: boolean; disabled?: boolean; icon?: IconName; testID?: string; size?: "sm" | "md";
}) {
  const primary = tone === "primary";
  const ghost = tone === "ghost";
  const ink = primary ? colors.onPrimary : tone === "danger" ? colors.danger : ghost ? colors.primary : colors.text;
  const sm = size === "sm";
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy, disabled: busy || disabled }} disabled={busy || disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, sm && { minHeight: 44, borderRadius: radius.md },
        primary ? { backgroundColor: pressed ? colors.primaryDark : colors.primary } : ghost ? styles.ghost : { backgroundColor: pressed ? colors.divider : colors.card, borderWidth: 1, borderColor: colors.borderStrong },
        (disabled && !busy) && { opacity: 0.45 }, pressed && ghost && { backgroundColor: colors.primaryLight }]}>
      {busy ? <ActivityIndicator color={primary ? colors.onPrimary : colors.primary} /> : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          {icon && <Ionicons name={icon} size={sm || ghost ? 18 : 20} color={ink} />}
          <Text style={{ color: ink, fontSize: sm || ghost ? font.small + 1 : font.body, fontWeight: "600" }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Floating action button for a home screen's main action. */
export function Fab({ icon, label, onPress, index = 0, testID }: { icon: IconName; label: string; onPress: () => void; index?: number; testID?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress}
      style={({ pressed }) => [styles.fab, { bottom: space.lg + index * 64 }, pressed && { backgroundColor: colors.primaryDark }]}>
      <Ionicons name={icon} size={22} color={colors.onPrimary} />
      <Text style={{ color: colors.onPrimary, fontWeight: "700", fontSize: font.body }}>{label}</Text>
    </Pressable>
  );
}

/** A tappable row: icon, title, a line under it, something on the right, chevron. */
export function ListRow({ icon, iconTone = "blue", title, subtitle, right, onPress, testID, chevron = !!onPress, danger, accessibilityLabel, children }: {
  icon?: IconName; iconTone?: Tone; title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; testID?: string; chevron?: boolean; danger?: boolean;
  accessibilityLabel?: string; children?: ReactNode;
}) {
  const [bg, fg] = TONE[danger ? "red" : iconTone];
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 }}>
      {icon && <View style={{ width: 38, height: 38, borderRadius: radius.md, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}><Ionicons name={icon} size={20} color={fg} /></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ fontSize: font.body, fontWeight: "600", color: danger ? colors.danger : colors.text }}>{title}</Text>
        {!!subtitle && <Text numberOfLines={2} style={{ fontSize: font.small, color: colors.muted, lineHeight: 20 }}>{subtitle}</Text>}
        {children}
      </View>
      {right}
      {chevron && <Ionicons name="chevron-forward" size={20} color={colors.subtle} />}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => pressed && { backgroundColor: colors.divider }}>
      {body}
    </Pressable>
  );
}

/** A card that opens something; pressed state included. */
export function PressableCard({ onPress, children, testID, accessibilityLabel, style }: { onPress: () => void; children: ReactNode; testID?: string; accessibilityLabel?: string; style?: ViewStyle }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.divider }, style]}>
      {children}
    </Pressable>
  );
}

/** Square check box (visual; the row around it carries the accessibility role). */
export function Checkbox({ checked, busy }: { checked: boolean; busy?: boolean }) {
  return (
    <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: checked ? colors.success : colors.borderStrong, backgroundColor: checked ? colors.success : colors.card, alignItems: "center", justifyContent: "center" }}>
      {busy ? <ActivityIndicator size="small" color={checked ? colors.onPrimary : colors.primary} /> : checked && <Ionicons name="checkmark" size={18} color={colors.onPrimary} />}
    </View>
  );
}

export function Avatar({ name, size = 56 }: { name: string; size?: number }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : (parts[0]?.slice(0, 2) ?? "?");
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: size * 0.38, fontWeight: "700", color: colors.primary }}>{letters.toUpperCase()}</Text>
    </View>
  );
}

/** A figure with its label (KPI grid). */
export function StatTile({ label, value, sub, tone, icon, testID }: { label: string; value: string; sub?: string; tone?: Tone; icon?: IconName; testID?: string }) {
  const fg = tone ? TONE[tone][1] : colors.text;
  return (
    <View testID={testID} accessible accessibilityLabel={`${label}: ${value}${sub ? `, ${sub}` : ""}`} style={[styles.card, { flexBasis: "47%", flexGrow: 1, gap: space.xs }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {icon && <Ionicons name={icon} size={16} color={tone ? fg : colors.muted} />}
        <Text numberOfLines={2} style={{ flex: 1, fontSize: font.caption, color: colors.muted, fontWeight: "500" }}>{label}</Text>
      </View>
      <Text style={{ fontSize: font.display, fontWeight: "800", color: fg, fontVariant: ["tabular-nums"] }}>{value}</Text>
      {sub && <Text numberOfLines={2} style={{ fontSize: font.caption, color: colors.muted }}>{sub}</Text>}
    </View>
  );
}

/** label …… value (summaries: money, dates). */
export function InfoRow({ label, value, strong, tone }: { label: string; value: ReactNode; strong?: boolean; tone?: "danger" | "success" }) {
  const color = tone === "danger" ? colors.danger : tone === "success" ? colors.success : colors.text;
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.md, minHeight: 28 }}>
      <Text style={{ flex: 1, fontSize: font.small + 1, color: colors.muted }}>{label}</Text>
      <Text style={{ fontSize: strong ? font.lead : font.body, fontWeight: strong ? "700" : "500", color, textAlign: "right", fontVariant: ["tabular-nums"], flexShrink: 1 }}>{value}</Text>
    </View>
  );
}

/** Thin bar: delivered (dark) and received-not-delivered (light). Display only. */
export function Progress({ delivered, received, total }: { delivered: string; received: string; total: string }) {
  const w = Number(total) || 1;
  const d = Math.min(1, Number(delivered) / w);
  const r = Math.max(0, Math.min(1, Number(received) / w) - d);
  return (
    <View style={{ flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: colors.track }}>
      <View style={{ width: `${d * 100}%`, backgroundColor: colors.primary }} />
      <View style={{ width: `${r * 100}%`, backgroundColor: colors.primarySoft }} />
    </View>
  );
}

/** Previous / page n of m / next, for paged lists. */
export function Pager({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  const { t } = useT();
  if (totalPages <= 1) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.xs }}>
      <View style={{ flex: 1 }}>{page > 1 && <Button size="sm" icon="chevron-back" label={t("common.prev")} tone="outline" onPress={() => onChange(page - 1)} />}</View>
      <Text style={{ fontSize: font.small, color: colors.muted, fontVariant: ["tabular-nums"] }}>{t("mobile.pageOf", { page, total: totalPages })}</Text>
      <View style={{ flex: 1 }}>{page < totalPages && <Button size="sm" label={t("common.next")} tone="outline" onPress={() => onChange(page + 1)} />}</View>
    </View>
  );
}

/* ───────────────────────── Choice controls ───────────────────────── */

/** A selectable rounded chip (days, time slots, reminders, filters). */
export function Chip({ label, selected, onPress, testID, icon, count }: { label: string; selected: boolean; onPress: () => void; testID?: string; icon?: IconName; count?: number }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [styles.chip, selected ? { borderColor: colors.primary, backgroundColor: colors.primaryLight } : pressed && { backgroundColor: colors.divider }]}>
      {(icon || selected) && <Ionicons name={selected ? "checkmark" : icon!} size={16} color={selected ? colors.primary : colors.textSecondary} />}
      <Text style={{ fontSize: font.small, fontWeight: "600", color: selected ? colors.primary : colors.text }}>{label}</Text>
      {count !== undefined && <Text style={{ fontSize: font.small, fontWeight: "700", color: selected ? colors.primary : colors.muted }}>{count}</Text>}
    </Pressable>
  );
}

/** Two or three views of one page (tabs inside a screen), with optional counts. */
export function Segmented<K extends string>({ items, value, onChange, label }: { items: { key: K; label: string; count?: number; testID?: string }[]; value: K; onChange: (k: K) => void; label?: string }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: "row", padding: 3, backgroundColor: colors.track, borderRadius: radius.md }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} testID={it.testID} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(it.key)}
            style={[{ flex: 1, minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, paddingHorizontal: 6 }, on && { backgroundColor: colors.card, ...shadowCard }]}>
            <Text numberOfLines={1} style={{ fontWeight: "600", fontSize: font.small, color: on ? colors.text : colors.muted }}>{it.label}</Text>
            {it.count !== undefined && <Text style={{ fontWeight: "700", fontSize: font.caption, color: on ? colors.primary : colors.subtle }}>{it.count}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

/** How long the sheet takes to slide away before the camera or picker may open (iOS). */
const SHEET_CLOSE_MS = 350;

/** The bottom sheet frame: backdrop, grab handle, title. */
function Sheet({ visible, title, onClose, children, tall }: { visible: boolean; title?: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t("common.close")} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }, tall && { height: "80%" }]}>
          <View style={styles.grabber} />
          {title && <Text accessibilityRole="header" style={{ fontSize: font.lead, fontWeight: "700", color: colors.text, marginBottom: space.sm, paddingHorizontal: space.sm }}>{title}</Text>}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export type SheetChoice = { key: string; label: string; icon: IconName; testID: string; hint?: string };

/** A sheet from the bottom of the screen with a few choices and Cancel (after Lova Driver), so a section offers one button. */
export function ChoiceSheet({ visible, title, choices, onChoose, onClose }: { visible: boolean; title: string; choices: SheetChoice[]; onChoose: (key: string) => void; onClose: () => void }) {
  const { t } = useT();
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      {choices.map((c) => (
        <Pressable key={c.key} testID={c.testID} accessibilityRole="button" accessibilityLabel={c.label}
          onPress={() => { onClose(); setTimeout(() => onChoose(c.key), SHEET_CLOSE_MS); }}
          style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: colors.background }]}>
          <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={c.icon} size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: font.body, fontWeight: "600", color: colors.text }}>{c.label}</Text>
            {c.hint && <Text style={{ fontSize: font.small, color: colors.muted }}>{c.hint}</Text>}
          </View>
        </Pressable>
      ))}
      <View style={{ marginTop: space.sm }}><Button label={t("common.cancel")} tone="outline" onPress={onClose} /></View>
    </Sheet>
  );
}

export type PickerOption<T extends string> = { value: T; label: string; sub?: string };

/** A list to choose one from, in a sheet; a search box appears when the list is long. */
export function PickerSheet<T extends string>({ visible, title, options, value, onChange, onClose, testPrefix, searchPlaceholder }: {
  visible: boolean; title: string; options: PickerOption<T>[]; value: T | null; onChange: (v: T) => void; onClose: () => void; testPrefix: string; searchPlaceholder?: string;
}) {
  const { t } = useT();
  const [q, setQ] = useState("");
  // Each opening starts with an empty search (state adjusted during render, not in an effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) { setWasVisible(visible); if (visible) setQ(""); }
  const searchable = options.length > 8;
  const shown = useMemo(() => {
    const needle = fold(q.trim());
    return needle ? options.filter((o) => fold(`${o.label} ${o.sub ?? ""}`).includes(needle)) : options;
  }, [options, q]);
  return (
    <Sheet visible={visible} title={title} onClose={onClose} tall={searchable}>
      {searchable && <View style={{ marginBottom: space.sm }}><SearchField value={q} onChangeText={setQ} placeholder={searchPlaceholder ?? t("common.search")} testID={`${testPrefix}-search`} autoFocus={false} /></View>}
      <FlatList data={shown} keyExtractor={(o) => o.value || "none"} keyboardShouldPersistTaps="handled" style={searchable ? { flex: 1 } : { maxHeight: 420 }}
        ListEmptyComponent={<Text style={{ padding: space.lg, textAlign: "center", color: colors.muted, fontSize: font.small }}>{t("mobile.noMatch")}</Text>}
        renderItem={({ item: o }) => {
          const on = o.value === value;
          return (
            <Pressable testID={`${testPrefix}-${o.value || "none"}`} accessibilityRole="button" accessibilityState={{ selected: on }}
              onPress={() => { onChange(o.value); onClose(); }} style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: colors.background }, on && { backgroundColor: colors.primaryLight }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: font.body, fontWeight: on ? "700" : "500", color: on ? colors.primary : colors.text }}>{o.label}</Text>
                {o.sub && <Text numberOfLines={1} style={{ fontSize: font.small, color: colors.muted }}>{o.sub}</Text>}
              </View>
              {on && <Ionicons name="checkmark" size={22} color={colors.primary} />}
            </Pressable>
          );
        }} />
    </Sheet>
  );
}

/** A labelled choice that opens a sheet of options (searchable when long). */
export function ChoiceList<T extends string>({ id, label, value, options, onChange, placeholder, error }: {
  id: string; label: string; value: T; options: PickerOption<T>[]; onChange: (v: T) => void; placeholder?: string; error?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? "";
  return (
    <View style={{ gap: 6 }}>
      <Text nativeID={`${id}-label`} style={styles.label}>{label}</Text>
      <Pressable testID={id} accessibilityRole="button" accessibilityLabel={`${label}: ${current}`} accessibilityState={{ expanded: open }} onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.inputBox, { minHeight: 50, paddingHorizontal: space.md }, error ? { borderColor: colors.danger } : null, pressed && { backgroundColor: colors.divider }]}>
        <Text style={{ flex: 1, fontSize: font.body, color: current ? colors.text : colors.subtle }} numberOfLines={1}>{current || placeholder}</Text>
        <Ionicons name="chevron-down" size={20} color={colors.muted} />
      </Pressable>
      {error && <Text style={styles.error}>{error}</Text>}
      <PickerSheet visible={open} title={label} options={options} value={value} onChange={onChange} onClose={() => setOpen(false)} testPrefix={id} />
    </View>
  );
}

/* ───────────────────────── Inputs ───────────────────────── */

/** The text box every form uses. */
export const inputStyle = { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 12, fontSize: font.body, color: colors.text, backgroundColor: colors.card } as const;

/** A labelled text field; the label is read with the box, the hint or error under it; `right` adds a button inside the box. */
export function Field({ id, label, required, hint, error, filled, right, inputRef, ...input }: {
  id: string; label: string; required?: boolean; hint?: string; error?: string; filled?: boolean; right?: ReactNode; inputRef?: Ref<TextInput>;
} & Omit<TextInputProps, "style">) {
  const { t } = useT();
  const [focused, setFocused] = useState(false);
  const off = input.editable === false;
  return (
    <View style={{ gap: 6 }}>
      <Text nativeID={`${id}-label`} style={styles.label}>{label}{required ? <Text style={{ color: colors.danger }}> *</Text> : ""}</Text>
      <View style={[styles.inputBox, input.multiline && { alignItems: "flex-start" }, filled ? { borderColor: colors.primary, backgroundColor: colors.primaryLight } : null,
        focused ? { borderColor: colors.primary, borderWidth: 1.5 } : null, error ? { borderColor: colors.danger } : null, off && { backgroundColor: colors.background }]}>
        <TextInput ref={inputRef} testID={id} accessibilityLabelledBy={`${id}-label`} placeholderTextColor={colors.subtle} {...input}
          onFocus={(e) => { setFocused(true); input.onFocus?.(e); }} onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
          style={[styles.input, input.multiline ? { minHeight: 96, textAlignVertical: "top" } : null, off && { color: colors.textSecondary }]} />
        {right}
      </View>
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>
        : filled ? (
          <View testID={`${id}-filled`} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Ionicons name="scan-outline" size={14} color={colors.primary} />
            <Text style={{ fontSize: font.caption, color: colors.primary }}>{t("scan.check")}</Text>
          </View>
        ) : hint ? <Text style={{ fontSize: font.caption, color: colors.muted, lineHeight: 18 }}>{hint}</Text> : null}
    </View>
  );
}

/** A password box with show/hide. */
export function PasswordField(props: Omit<Parameters<typeof Field>[0], "secureTextEntry" | "right">) {
  const { t } = useT();
  const [shown, setShown] = useState(false);
  return (
    <Field {...props} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false}
      right={<IconButton icon={shown ? "eye-off-outline" : "eye-outline"} label={t(shown ? "mobile.hidePassword" : "mobile.showPassword")} onPress={() => setShown(!shown)} color={colors.muted} size={22} />} />
  );
}

/** A search box with a clear button. */
export function SearchField({ value, onChangeText, placeholder, testID, autoFocus }: { value: string; onChangeText: (s: string) => void; placeholder: string; testID?: string; autoFocus?: boolean }) {
  const { t } = useT();
  return (
    <View style={[styles.inputBox, { minHeight: 46, paddingLeft: space.md, backgroundColor: colors.card }]}>
      <Ionicons name="search" size={20} color={colors.muted} />
      <TextInput testID={testID} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.subtle} autoFocus={autoFocus}
        accessibilityLabel={placeholder} returnKeyType="search" autoCorrect={false} style={[styles.input, { paddingLeft: space.sm }]} />
      {value.length > 0 && <IconButton icon="close-circle" label={t("mobile.clearSearch")} color={colors.subtle} size={20} onPress={() => onChangeText("")} />}
    </View>
  );
}

/**
 * A Field for an amount, quantity or day count: groups thousands while it is typed, in the language's
 * marks (1.250.000,5 in Vietnamese), as the web NumberInput and the Lova apps do. value and
 * onChangeText carry the text in those marks, read with parseDecimalInput. `whole` takes no decimals.
 */
export function NumberField({ value, onChangeText, whole, ...field }: Omit<Parameters<typeof Field>[0], "value" | "onChangeText" | "keyboardType"> & {
  value: string; onChangeText: (text: string) => void; whole?: boolean;
}) {
  const { lang } = useT();
  const marks = numberMarks(lang);
  const [edit, setEdit] = useState<(TypedNumber & { emitted: string }) | null>(null);
  const live = edit && edit.emitted === value ? edit : null;
  const shown = live ? live.text : /^-?\d+$/.test(value) ? groupNumber(value, marks) : value;
  return (
    <Field {...field} value={shown} keyboardType={whole ? "number-pad" : "decimal-pad"}
      onChangeText={(text) => {
        // A phone's number pad types at the end; a longer change is a paste.
        const grew = text.length - shown.length;
        const inputType = grew < 0 ? "deleteContentBackward" : grew === 1 && text.startsWith(shown) ? "insertText" : "insertFromPaste";
        const next = editNumber({ text, caret: text.length, from: inputType === "insertText" ? shown.length : grew < 0 ? text.length : 0, before: shown, inputType,
          pending: live?.pending, marked: live?.marked, padDecimal: live?.padDecimal }, marks, whole);
        if (next.ignored) return;
        const emitted = next.value === null ? next.text : groupNumber(next.value, marks);
        setEdit({ ...next, emitted });
        onChangeText(emitted);
      }}
      onBlur={(e) => { if (live?.value !== null) setEdit(null); field.onBlur?.(e); }} />
  );
}

/** A date as dd/mm/yyyy: typed, or chosen on a calendar from the button in the box. */
export function DateField({ value, onChangeText, ...field }: Omit<Parameters<typeof Field>[0], "value" | "onChangeText" | "keyboardType" | "right"> & { value: string; onChangeText: (text: string) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const off = field.editable === false;
  return (
    <>
      <Field {...field} value={value} onChangeText={onChangeText} placeholder={field.placeholder ?? "dd/mm/yyyy"} keyboardType="numbers-and-punctuation"
        right={off ? undefined : <IconButton testID={`${field.id}-calendar`} icon="calendar-outline" label={t("mobile.pickDate")} onPress={() => setOpen(true)} size={22} />} />
      <CalendarSheet visible={open} title={field.label} value={parseDayInput(value)} onClose={() => setOpen(false)} onPick={(iso) => { onChangeText(formatDate(iso)); setOpen(false); }} />
    </>
  );
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** A month calendar in a sheet (week starts Monday, as in Vietnam). */
export function CalendarSheet({ visible, title, value, onPick, onClose }: { visible: boolean; title: string; value: string | null; onPick: (iso: string) => void; onClose: () => void }) {
  const { t, lang } = useT();
  const today = todayISO();
  const start = value ?? today;
  const [cursor, setCursor] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
  // Each opening shows the chosen day's month (state adjusted during render, not in an effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) { setWasVisible(visible); if (visible) setCursor({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 }); }
  const first = new Date(cursor.y, cursor.m, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const month = first.toLocaleDateString(lang === "vi" ? "vi-VN" : "en-GB", { month: "long", year: "numeric" });
  const shift = (n: number) => setCursor(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: space.sm }}>
        <IconButton icon="chevron-back" label={t("common.prev")} onPress={() => shift(-1)} />
        <Text style={{ flex: 1, textAlign: "center", fontSize: font.body, fontWeight: "700", color: colors.text, textTransform: "capitalize" }}>{month}</Text>
        <IconButton icon="chevron-forward" label={t("common.next")} onPress={() => shift(1)} />
      </View>
      <View style={{ flexDirection: "row" }}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <Text key={d} style={{ flex: 1, textAlign: "center", fontSize: font.caption, color: colors.muted, fontWeight: "600", paddingVertical: 6 }}>{t(`mobile.weekday.${d}`)}</Text>)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((d, i) => {
          if (d === null) return <View key={i} style={{ width: `${100 / 7}%`, height: 46 }} />;
          const day = iso(cursor.y, cursor.m, d);
          const on = day === value;
          const isToday = day === today;
          return (
            <Pressable key={i} testID={`calendar-${day}`} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={formatDate(day)} onPress={() => onPick(day)}
              style={{ width: `${100 / 7}%`, height: 46, alignItems: "center", justifyContent: "center" }}>
              <View style={[{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" }, on ? { backgroundColor: colors.primary } : isToday ? { borderWidth: 1.5, borderColor: colors.primary } : null]}>
                <Text style={{ fontSize: font.body, fontWeight: on || isToday ? "700" : "400", color: on ? colors.onPrimary : isToday ? colors.primary : colors.text }}>{d}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
        <View style={{ flex: 1 }}><Button label={t("common.cancel")} tone="outline" onPress={onClose} /></View>
        <View style={{ flex: 1 }}><Button testID="calendar-today" label={t("mobile.today")} tone="outline" onPress={() => onPick(today)} /></View>
      </View>
    </Sheet>
  );
}

/* ───────────────────────── Photos ───────────────────────── */

/** One button for a photo: a sheet takes one with the camera or chooses one from the phone (`${testID}-camera`, `${testID}-library`). */
export function PhotoButton({ label, onPick, testID, tone = "primary", icon = "camera-outline", busy, disabled }: {
  label: string; onPick: (fromLibrary: boolean) => void; testID: string; tone?: "primary" | "outline" | "ghost"; icon?: IconName; busy?: boolean; disabled?: boolean;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button testID={testID} tone={tone} icon={icon} label={label} busy={busy} disabled={disabled} onPress={() => setOpen(true)} />
      <PhotoSourceSheet visible={open} title={label} testID={testID} onClose={() => setOpen(false)} onPick={onPick} t={t} />
    </>
  );
}

function PhotoSourceSheet({ visible, title, testID, onClose, onPick, t }: { visible: boolean; title: string; testID: string; onClose: () => void; onPick: (fromLibrary: boolean) => void; t: ReturnType<typeof useT>["t"] }) {
  return (
    <ChoiceSheet visible={visible} title={title} onClose={onClose} onChoose={(key) => onPick(key === "library")}
      choices={[
        { key: "camera", label: t("scan.take"), icon: "camera-outline", testID: `${testID}-camera` },
        { key: "library", label: t("scan.pick"), icon: "images-outline", testID: `${testID}-library` },
      ]} />
  );
}

export type StripPhoto = { key: string; uri: string; label: string; sent?: boolean; removable?: boolean };

/** Thumbnails with a remove button each, and a tile that adds one (camera or library). */
export function PhotoStrip({ photos, onRemove, onPick, addLabel, addTestID, removeLabel }: {
  photos: StripPhoto[]; onRemove?: (key: string) => void; onPick?: (fromLibrary: boolean) => void; addLabel: string; addTestID: string; removeLabel: (p: StripPhoto) => string;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const size = 88;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {photos.map((p) => (
        <View key={p.key} style={{ width: size, gap: 4 }}>
          <Image source={{ uri: p.uri }} accessibilityLabel={p.label} style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: colors.track }} />
          {p.sent && <View style={styles.photoBadge}><Ionicons name="checkmark-circle" size={20} color={colors.success} /></View>}
          {onRemove && p.removable !== false && !p.sent && (
            <Pressable accessibilityRole="button" accessibilityLabel={removeLabel(p)} onPress={() => onRemove(p.key)} hitSlop={10} style={styles.photoRemove}>
              <Ionicons name="close" size={16} color={colors.onPrimary} />
            </Pressable>
          )}
          <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>{p.label}</Text>
        </View>
      ))}
      {onPick && (
        <>
          <Pressable testID={addTestID} accessibilityRole="button" accessibilityLabel={addLabel} onPress={() => setOpen(true)}
            style={({ pressed }) => [{ width: size, height: size, borderRadius: radius.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.primarySoft, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: colors.primaryLight }, pressed && { opacity: 0.7 }]}>
            <Ionicons name="camera-outline" size={26} color={colors.primary} />
            <Text numberOfLines={2} style={{ fontSize: 12, color: colors.primary, fontWeight: "600", textAlign: "center", paddingHorizontal: 4 }}>{addLabel}</Text>
          </Pressable>
          <PhotoSourceSheet visible={open} title={addLabel} testID={addTestID} onClose={() => setOpen(false)} onPick={onPick} t={t} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, gap: space.sm, ...shadowCard },
  title: { fontSize: font.lead, fontWeight: "700", color: colors.text, marginTop: space.sm },
  label: { fontSize: font.small, fontWeight: "600", color: colors.textSecondary },
  error: { fontSize: font.caption, color: colors.danger },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  banner: { gap: space.md, padding: space.md + 2, borderRadius: radius.md },
  fab: { position: "absolute", right: space.lg, flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.primary, paddingHorizontal: 22, minHeight: 56, borderRadius: 28, elevation: 6, shadowColor: colors.shadow, shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  button: { minHeight: 50, borderRadius: radius.md + 2, alignItems: "center", justifyContent: "center", paddingHorizontal: space.lg },
  ghost: { minHeight: 44, backgroundColor: "transparent", paddingHorizontal: space.sm },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  appHeader: { backgroundColor: colors.card, paddingHorizontal: space.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  actionBar: { flexDirection: "row", gap: space.sm + 2, paddingHorizontal: space.lg, paddingVertical: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderStrong, backgroundColor: colors.card },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.xl + 4, borderTopRightRadius: radius.xl + 4, paddingHorizontal: space.md, paddingTop: space.sm },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: space.md },
  sheetRow: { flexDirection: "row", alignItems: "center", gap: space.md + 2, minHeight: 56, paddingHorizontal: space.sm, borderRadius: radius.md },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, minHeight: 40, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.card },
  inputBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, backgroundColor: colors.card },
  input: { flex: 1, paddingHorizontal: space.md, paddingVertical: 13, fontSize: font.body, color: colors.text, minHeight: 50 },
  photoBadge: { position: "absolute", top: 4, right: 4, backgroundColor: colors.card, borderRadius: 10 },
  photoRemove: { position: "absolute", top: -6, right: -6, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.card },
});
