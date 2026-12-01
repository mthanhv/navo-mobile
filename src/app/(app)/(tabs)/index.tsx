import { useCallback, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import NetInfo from "@react-native-community/netinfo";
import { api, type Page } from "../../../lib/api";
import { useSession } from "../../../lib/session";
import { homeIsToday, homeIsVisits } from "../../../lib/roles";
import { useT } from "../../../lib/i18n";
import { useApi } from "../../../lib/useApi";
import { formatDate, formatDecimal, todayISO } from "../../../lib/format";
import { listDrafts, sendDraft, type Draft } from "../../../lib/drafts";
import type { LineRow, Overview, POSummary, Task } from "../../../lib/types";
import {
  Banner, Checkbox, DataFreshness, EmptyState, Fab, ListGroup, ListRow, ListSkeleton, Meta, Pill, PressableCard, SectionHeader, StatTile, StatusLine,
  colors, flagIcon, font, radius, space,
} from "../../../components/ui";
import { VisitList } from "../../../components/Visits";

const ACTION = ["delivery_overdue", "over_delivered", "stock_short", "no_plan", "receipt_overdue", "over_ordered"];

/** Home: Sales and Delivery see "Hôm nay" (tasks, deliveries, goods arriving); accounting and admin the company overview (mockups MSalesToday / MLeader). */
export default function HomeScreen() {
  const { t } = useT();
  const { me, can } = useSession();
  const first = me?.user.full_name.split(" ").pop() ?? "";
  // Technicians read no contracts: their home is the visits assigned to them.
  if (homeIsVisits(can)) {
    return <VisitList mine header={<Hero top={t("mobile.hello", { name: first })} title={t("service.title")} />} />;
  }
  if (!can("contracts.read")) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Hero top={t("mobile.hello", { name: first })} title={t("mobile.tabs.overview")} />
        <View style={{ padding: space.lg }}><EmptyState icon="desktop-outline" title={t("mobile.webOnly")} /></View>
      </View>
    );
  }
  return me && homeIsToday(me.user.roles) ? <SalesToday first={first} /> : <LeaderHome first={first} />;
}

type HeroStat = { label: string; value: number; alert?: boolean; onPress?: () => void; testID?: string };

/** The dark band at the top of a home screen: greeting, title, a line under it, up to three figures. */
function Hero({ top, title, sub, stats, action }: { top: string; title: string; sub?: string; stats?: HeroStat[]; action?: ReactNode }) {
  return (
    <SafeAreaView edges={["top"]} style={{ backgroundColor: colors.hero }}>
      <View style={{ paddingHorizontal: space.lg + 4, paddingTop: space.sm, paddingBottom: space.lg + 4, gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: colors.heroMuted, fontSize: font.small }}>{top}</Text>
            <Text accessibilityRole="header" style={{ color: colors.onPrimary, fontSize: font.display, fontWeight: "800", letterSpacing: -0.3 }}>{title}</Text>
            {sub && <Text style={{ color: colors.heroMuted, fontSize: font.caption }}>{sub}</Text>}
          </View>
          {action}
        </View>
        {stats && stats.length > 0 && (
          <View style={{ flexDirection: "row", gap: space.sm }}>
            {stats.map((s) => {
              const body = (
                <>
                  <Text style={{ color: s.alert && s.value > 0 ? colors.heroAlert : colors.onPrimary, fontSize: font.headline, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{s.value}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                    <Text numberOfLines={1} style={{ flex: 1, color: colors.heroMuted, fontSize: font.caption }}>{s.label}</Text>
                    {s.onPress && <Ionicons name="chevron-forward" size={12} color={colors.heroMuted} />}
                  </View>
                </>
              );
              const style = { flex: 1, backgroundColor: colors.heroSurface, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm + 2 } as const;
              return s.onPress
                ? <Pressable key={s.label} testID={s.testID} accessibilityRole="button" accessibilityLabel={`${s.label}: ${s.value}`} onPress={s.onPress} style={({ pressed }) => [style, pressed && { opacity: 0.75 }]}>{body}</Pressable>
                : <View key={s.label} accessible accessibilityLabel={`${s.label}: ${s.value}`} style={style}>{body}</View>;
            })}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

/** A scrolling home body under the Hero (the hero handles the top safe area). */
function HomeBody({ hero, children, refreshing, onRefresh, fab }: { hero: ReactNode; children: ReactNode; refreshing: boolean; onRefresh: () => void; fab?: ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {hero}
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: fab ? 104 : space.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}>
        {children}
      </ScrollView>
      {fab}
    </View>
  );
}

function shortDetail(t: ReturnType<typeof useT>["t"], lang: "vi" | "en", r: LineRow, code: string) {
  const p = r.flags.find((f) => f.code === code)?.params ?? {};
  const n = (v?: string) => formatDecimal(v ?? "0", lang);
  return t(`mobile.attn.${code}`, { remaining: n(p.remaining ?? r.remaining), unit: r.unit, days: p.days_late ?? "", needed: n(p.needed), available: n(p.available ?? r.available), over: n(p.over) });
}

const clock = (d: Date | null, lang: string) => (d ? d.toLocaleTimeString(lang === "vi" ? "vi-VN" : "en-GB", { hour: "2-digit", minute: "2-digit" }) : "");

function LeaderHome({ first }: { first: string }) {
  const { t, lang } = useT();
  const { can } = useSession();
  const { data, fetchedAt, error, loading, refreshing, offline, reload } = useApi<Overview>("/reports/overview");
  const time = clock(fetchedAt, lang);
  const attention = (data?.attention ?? []).flatMap((r) => {
    const f = r.flags.find((x) => ACTION.includes(x.code));
    return f ? [{ r, flag: f }] : [];
  });
  return (
    <HomeBody refreshing={refreshing} onRefresh={reload}
      hero={<Hero top={t("mobile.hello", { name: first })} title={t("mobile.tabs.overview")} sub={`${t("mobile.wholeCompany")} · ${time ? t("common.asOf", { time }) : t("mobile.pullHint")}`} />}>
      <DataFreshness data={data} error={error} fetchedAt={fetchedAt} offline={offline} onRetry={reload} hideTime />
      {loading && !data && <ListSkeleton rows={2} />}
      {data && (
        <>
          {/* Every figure comes from the API (the phone only shows them). */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
            <StatTile icon="alert-circle" tone={(data.flag_counts.delivery_overdue ?? 0) > 0 ? "red" : undefined} label={t("mobile.kpi.overdue")} value={formatDecimal(String(data.flag_counts.delivery_overdue ?? 0), lang)} sub={t("mobile.kpi.inContracts", { count: data.overdue_contracts ?? 0 })} />
            <StatTile icon="calendar-clear-outline" tone={(data.flag_counts.no_plan ?? 0) > 0 ? "amber" : undefined} label={t("mobile.kpi.noPlan")} value={formatDecimal(String(data.flag_counts.no_plan ?? 0), lang)} sub={t("mobile.kpi.toDeliver")} />
            <StatTile icon="car-outline" label={t("mobile.kpi.deliveries")} value={formatDecimal(String(data.upcoming.length), lang)} sub={t("mobile.kpi.firmTentative", { firm: data.upcoming_firm ?? 0, tentative: data.upcoming_tentative ?? 0 })} />
            <StatTile icon="cube-outline" label={t("mobile.kpi.poWaiting")} value={formatDecimal(String(data.purchase_orders_awaiting_goods), lang)} sub={t("mobile.kpi.lateLines", { count: data.flag_counts.receipt_overdue ?? 0 })} />
          </View>
          {can("service.plan") && (
            <ListGroup>
              <ListRow testID="home-visits" icon="construct-outline" title={t("service.title")} subtitle={t("service.allHint")} onPress={() => router.push("/(app)/visits")} />
            </ListGroup>
          )}
          <SectionHeader title={t("overview.needsAction")} count={attention.length} tone="red" action={{ label: t("mobile.seeAll"), onPress: () => router.push("/(app)/(tabs)/contracts") }} />
          {attention.length === 0 && <EmptyState compact icon="checkmark-done-outline" title={t("overview.introClear")} />}
          {attention.slice(0, 6).map(({ r, flag }) => (
            <PressableCard key={r.contract_line_id} onPress={() => router.push(`/(app)/contract/${r.contract_id}`)}>
              <StatusLine tone={flag.severity === "critical" ? "red" : "amber"} icon={flagIcon(flag)}>{t(`flags.${flag.code}`)}</StatusLine>
              <Text style={{ fontSize: font.body, fontWeight: "700", color: colors.text }}>{r.name_on_contract}</Text>
              <Text style={{ fontSize: font.small + 1, color: colors.textSecondary }}>{shortDetail(t, lang, r, flag.code)}</Text>
              <Meta numberOfLines={1}>{r.contract_number} · {r.customer_name} · {r.owner_name}</Meta>
            </PressableCard>
          ))}
        </>
      )}
    </HomeBody>
  );
}

function SalesToday({ first }: { first: string }) {
  const { t, lang } = useT();
  const { can } = useSession();
  const overview = useApi<Overview>("/reports/overview");
  const tasks = useApi<Task[]>("/tasks");
  const pos = useApi<Page<POSummary>>("/purchase-orders?view=awaiting&page_size=50");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [sending, setSending] = useState(false);
  const [changing, setChanging] = useState<string | null>(null);
  const reloadTasks = tasks.reload;
  useFocusEffect(useCallback(() => {
    void listDrafts().then(setDrafts);
    reloadTasks();
  }, [reloadTasks]));
  const reload = () => { overview.reload(); tasks.reload(); pos.reload(); void listDrafts().then(setDrafts); };
  const today = todayISO();
  const arriving = (pos.data?.items ?? []).filter((p) => p.due_this_week);
  const open = (tasks.data ?? []).filter((x) => !x.done_at).length;
  const toggle = async (task: Task) => {
    setChanging(task.id);
    try {
      await api(`/tasks/${task.id}/${task.done_at ? "reopen" : "done"}`, { method: "POST" });
      tasks.reload();
    } finally {
      setChanging(null);
    }
  };
  const sendAll = async () => {
    const net = await NetInfo.fetch();
    if (net.isConnected === false) return;
    setSending(true);
    for (const d of drafts) await sendDraft(d).catch(() => undefined);
    setDrafts(await listDrafts());
    setSending(false);
    tasks.reload();
  };
  // One freshness line for the three sources: offline if any is, the first error, the oldest time.
  const sources = [overview, tasks, pos];
  const fresh = {
    data: sources.some((s) => s.data != null) ? true : null,
    error: sources.find((s) => s.error != null)?.error ?? null,
    offline: sources.some((s) => s.offline),
    fetchedAt: sources.map((s) => s.fetchedAt).filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime())[0] ?? null,
  };
  const dateLabel = `${t(`mobile.weekdayLong.${new Date(`${today}T00:00:00`).getDay()}`)}, ${formatDate(today)}`;
  const time = clock(fresh.fetchedAt, lang);
  const hero = (
    <Hero top={dateLabel} title={t("mobile.today")} sub={time ? t("common.asOf", { time }) : undefined}
      action={can("contracts.write") ? (
        <Pressable testID="new-lead" accessibilityRole="button" accessibilityLabel={t("mobile.newLead")} onPress={() => router.push("/(app)/lead-new")}
          style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.heroSurface }, pressed && { opacity: 0.75 }]}>
          <Ionicons name="person-add-outline" size={18} color={colors.onPrimary} />
          <Text style={{ color: colors.onPrimary, fontWeight: "600", fontSize: font.small }}>{t("mobile.newLead")}</Text>
        </Pressable>
      ) : undefined}
      stats={[
        { label: t("mobile.stat.tasks"), value: open },
        { label: t("overview.needsAction"), value: overview.data?.needs_action ?? 0, alert: true, testID: "home-needs-action", onPress: () => router.push("/(app)/(tabs)/contracts") },
        { label: t("mobile.stat.deliveries"), value: overview.data?.upcoming.length ?? 0 },
      ]} />
  );
  return (
    <HomeBody hero={hero} refreshing={overview.refreshing} onRefresh={reload}
      fab={<Fab icon="mic" label={t("mobile.quickNote")} testID="quick-note" onPress={() => router.push("/(app)/note")} />}>
      <DataFreshness {...fresh} onRetry={reload} hideTime />
      {drafts.length > 0 && (
        <Banner tone="amber" icon="document-text-outline" title={t("mobile.unsent", { count: drafts.length })}
          secondaryAction={{ label: t("mobile.open"), onPress: () => router.push({ pathname: "/(app)/note", params: { draft: drafts[0].id } }) }}
          action={{ label: t("note.sendNow"), onPress: () => void sendAll(), busy: sending, testID: "drafts-send" }}>
          {drafts[0].customerName} · {new Date(drafts[0].writtenAt).toLocaleTimeString(lang === "vi" ? "vi-VN" : "en-GB", { hour: "2-digit", minute: "2-digit" })}
        </Banner>
      )}
      {can("contracts.write") && (
        <ListGroup>
          <ListRow testID="home-week" icon="calendar-outline" title={t("weekly.title")} subtitle={t("weekly.homeHint")} onPress={() => router.push("/(app)/week")} />
        </ListGroup>
      )}

      <SectionHeader title={t("mobile.tasks", { count: open })} />
      {tasks.loading && !tasks.data && <ListSkeleton rows={2} />}
      {tasks.data?.length === 0 && <EmptyState compact icon="checkmark-done-outline" title={t("mobile.noTasks")} />}
      {!!tasks.data?.length && (
        <ListGroup>
          {tasks.data.map((task) => {
            const done = !!task.done_at;
            const late = !done && !!task.due_on && task.due_on < today;
            const meta = done ? t("mobile.done") : [task.due_on ? (late ? t("mobile.lateSince", { date: formatDate(task.due_on) }) : formatDate(task.due_on)) : "", task.customer_name ?? ""].filter(Boolean).join(" · ");
            return (
              <Pressable key={task.id} accessibilityRole="checkbox" accessibilityState={{ checked: done, busy: changing === task.id }} accessibilityLabel={t("mobile.markDone", { text: task.title })}
                onPress={() => void toggle(task)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 }, pressed && { backgroundColor: colors.divider }]}>
                <Checkbox checked={done} busy={changing === task.id} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: font.body, fontWeight: "600", color: done ? colors.muted : colors.text, textDecorationLine: done ? "line-through" : "none" }}>{task.title}</Text>
                  {!!meta && <Meta tone={done ? "success" : late ? "danger" : undefined}>{meta}</Meta>}
                </View>
              </Pressable>
            );
          })}
        </ListGroup>
      )}

      <SectionHeader title={t("mobile.deliveriesWeek")} count={overview.data?.upcoming.length} tone="blue" />
      {overview.loading && !overview.data && <ListSkeleton rows={1} />}
      {overview.data?.upcoming.length === 0 && <EmptyState compact icon="car-outline" title={t("overview.noUpcoming")} />}
      {!!overview.data?.upcoming.length && (
        <ListGroup>
          {overview.data.upcoming.map((u) => (
            <Pressable key={u.id} accessibilityRole="button" onPress={() => router.push(`/(app)/contract/${u.contract_id}`)}
              style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md }, pressed && { backgroundColor: colors.divider }]}>
              <View style={{ width: 52, paddingVertical: 6, alignItems: "center", borderRadius: radius.md, backgroundColor: colors.primaryLight }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>{t(`mobile.weekday.${new Date(`${u.planned_on}T00:00:00`).getDay()}`)}</Text>
                <Text style={{ fontSize: font.body, fontWeight: "800", color: colors.text }}>{u.planned_on.slice(8, 10)}/{u.planned_on.slice(5, 7)}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ fontSize: font.body, fontWeight: "600", color: colors.text }}>{u.customer_name}</Text>
                <Meta numberOfLines={1}>{u.item_name ? `${u.item_name} · ${formatDecimal(u.quantity, lang)} ${u.unit}` : t("mobile.lineCount", { count: u.lines })}</Meta>
              </View>
              <Pill tone="blue" dashed={u.firmness === "tentative"}>{t(`status.${u.firmness}`)}</Pill>
            </Pressable>
          ))}
        </ListGroup>
      )}

      <SectionHeader title={t("mobile.arriving")} count={pos.data ? arriving.length : undefined} tone="blue" />
      {pos.loading && !pos.data && <ListSkeleton rows={1} />}
      {pos.data && arriving.length === 0 && <EmptyState compact icon="cube-outline" title={t("mobile.noArriving")} />}
      {arriving.length > 0 && (
        <ListGroup>
          {arriving.map((p) => (
            <ListRow key={p.id} icon="cube-outline" iconTone={p.late ? "red" : "blue"} title={`${p.number} · ${p.supplier_name}`}
              subtitle={t("mobile.forContract", { contract: p.contract_number, customer: p.customer_name })} onPress={() => router.push(`/(app)/contract/${p.contract_id}`)}>
              <Meta tone={p.late ? "danger" : undefined}>{p.late ? t("mobile.lateSince", { date: formatDate(p.next_expected_on) }) : t("mobile.expected", { date: formatDate(p.next_expected_on) })}</Meta>
            </ListRow>
          ))}
        </ListGroup>
      )}
    </HomeBody>
  );
}
