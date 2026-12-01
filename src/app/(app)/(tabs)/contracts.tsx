import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { useT } from "../../../lib/i18n";
import { useApi } from "../../../lib/useApi";
import { formatDate } from "../../../lib/format";
import { contractAttentionText, type StatusTone } from "../../../lib/contractText";
import type { Page } from "../../../lib/api";
import type { Contract } from "../../../lib/types";
import { DataFreshness, EmptyState, ListSkeleton, Meta, PageHeader, Pager, PressableCard, Screen, SearchField, Segmented, StatusLine, colors, font, space, type Tone } from "../../../components/ui";

type Tab = "action" | "soon" | "all";
type ContractPage = Page<Contract> & { counts?: Record<string, number> };

const TONE: Record<StatusTone, Tone> = { red: "red", amber: "amber", gray: "gray", ok: "blue", done: "green" };
const ICON = { red: "alert-circle", amber: "warning", gray: "information-circle", ok: "checkmark-circle-outline", done: "checkmark-circle" } as const;

/** Active contracts in the user's scope (the API decides the scope), filtered as on the web list (S-03). */
export default function ContractsScreen() {
  const { t, lang } = useT();
  const [tab, setTab] = useState<Tab>("action");
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  // Search as the person types, after a short pause.
  useEffect(() => { const h = setTimeout(() => { setQ(typed.trim()); setPage(1); }, 350); return () => clearTimeout(h); }, [typed]);
  const { data, error, fetchedAt, loading, refreshing, offline, reload } = useApi<ContractPage>(`/contracts?tab=${tab}&page_size=30&page=${page}${q ? `&q=${encodeURIComponent(q)}` : ""}`);
  const c = data?.counts;
  return (
    <Screen refreshing={refreshing} onRefresh={reload}
      header={
        <PageHeader title={t("contracts.title")}>
          <SearchField testID="contracts-search" value={typed} onChangeText={setTyped} placeholder={t("contracts.searchPlaceholder")} />
          <Segmented label={t("contracts.quickFilter")} value={tab} onChange={(k) => { setTab(k); setPage(1); }}
            items={[
              { key: "action", label: t("contracts.needsAction"), count: c?.action, testID: "contracts-action" },
              { key: "soon", label: t("contracts.soon"), count: c?.soon, testID: "contracts-soon" },
              { key: "all", label: t("common.all"), count: c?.all, testID: "contracts-all" },
            ]} />
        </PageHeader>
      }>
      <DataFreshness data={data} error={error} fetchedAt={fetchedAt} offline={offline} onRetry={reload} />
      {loading && !data && <ListSkeleton rows={4} />}
      {data?.items.length === 0 && (q
        ? <EmptyState icon="search-outline" title={t("mobile.emptySearch", { q })} />
        : <EmptyState icon={tab === "action" ? "checkmark-done-outline" : "document-text-outline"} title={t(tab === "action" ? "contracts.emptyAction" : "contracts.empty")} />)}
      {data?.items.map((k) => {
        const att = contractAttentionText(t, lang, k.attention);
        const prog = k.progress;
        return (
          <PressableCard key={k.id} testID={`contract-${k.number ?? k.draft_number}`} onPress={() => router.push(`/(app)/contract/${k.id}`)}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.sm }}>
              <Text numberOfLines={1} style={{ flex: 1, fontSize: font.lead, fontWeight: "700", color: colors.text }}>{k.customer_name}</Text>
              <Text style={{ fontSize: font.caption, fontWeight: "600", color: colors.muted, fontVariant: ["tabular-nums"] }}>{k.number ?? k.draft_number}</Text>
            </View>
            <Text numberOfLines={2} style={{ fontSize: font.small + 1, color: colors.textSecondary }}>{k.title}</Text>
            {prog && (
              <View style={{ gap: 6, marginTop: 2 }}>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: "hidden" }}>
                  <View style={{ height: 6, width: `${(prog.fully_delivered / Math.max(prog.lines, 1)) * 100}%`, backgroundColor: colors.primary }} />
                </View>
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <Meta>{t("contracts.linesDelivered", { done: prog.fully_delivered, total: prog.lines })}</Meta>
                  <View style={{ flex: 1 }} />
                  {k.final_due_on && <Meta>{formatDate(k.final_due_on)}</Meta>}
                </View>
              </View>
            )}
            {k.status === "active" && <StatusLine tone={TONE[att.tone]} icon={ICON[att.tone]}>{att.text}</StatusLine>}
            <Meta>{k.owner_name}</Meta>
          </PressableCard>
        );
      })}
      {data && <Pager page={page} totalPages={data.pagination.totalPages} onChange={setPage} />}
    </Screen>
  );
}
