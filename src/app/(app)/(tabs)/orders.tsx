import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../../../lib/i18n";
import { useApi } from "../../../lib/useApi";
import { formatDate } from "../../../lib/format";
import type { Page } from "../../../lib/api";
import type { DOSummary, POSummary } from "../../../lib/types";
import { DataFreshness, EmptyState, ListSkeleton, Meta, PageHeader, Pager, Pill, PressableCard, Screen, Segmented, colors, font, space } from "../../../components/ui";

type Seg = "pos" | "dos";

/**
 * Leaders' operations report (N-09, AC-21): purchase orders still waiting for goods and the
 * deliveries planned to customers, kept apart and labelled, each opening its contract.
 */
export default function OrdersScreen() {
  const { t } = useT();
  const [seg, setSeg] = useState<Seg>("pos");
  const [page, setPage] = useState(1);
  const path = seg === "pos" ? `/purchase-orders?view=awaiting&page_size=50&page=${page}` : `/delivery-orders?view=planned&page_size=50&page=${page}`;
  const { data, error, fetchedAt, loading, refreshing, offline, reload } = useApi<Page<POSummary | DOSummary>>(path);
  const pick = (s: Seg) => { setSeg(s); setPage(1); };
  return (
    <Screen refreshing={refreshing} onRefresh={reload}
      header={
        <PageHeader title={t("mobile.orders.title")}>
          <Segmented value={seg} onChange={pick} items={[
            { key: "pos", label: t("mobile.orders.awaiting"), testID: "orders-pos" },
            { key: "dos", label: t("mobile.orders.planned"), testID: "orders-dos" },
          ]} />
        </PageHeader>
      }>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
        <Ionicons name="information-circle-outline" size={16} color={colors.muted} style={{ marginTop: 2 }} />
        <View style={{ flex: 1 }}><Meta>{seg === "pos" ? t("mobile.poMeaning") : t("mobile.doMeaning")}</Meta></View>
      </View>
      <DataFreshness data={data} error={error} fetchedAt={fetchedAt} offline={offline} onRetry={reload} />
      {loading && !data && <ListSkeleton rows={4} />}
      {data?.items.length === 0 && <EmptyState icon={seg === "pos" ? "cube-outline" : "car-outline"} title={seg === "pos" ? t("mobile.orders.noneAwaiting") : t("mobile.orders.nonePlanned")} />}
      {data?.items.map((x) => {
        const po = seg === "pos" ? (x as POSummary) : null;
        const d = seg === "dos" ? (x as DOSummary) : null;
        return (
          <PressableCard key={x.id} onPress={() => router.push(`/(app)/contract/${x.contract_id}`)}>
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
              <Pill tone={po ? "blue" : "green"} icon={po ? "cube-outline" : "car-outline"}>{po ? t("mobile.poLabel") : t("mobile.doLabel")}</Pill>
              <Text style={{ fontSize: font.small, fontWeight: "700", color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>{x.number}{x.reference ? ` · ${t("reference.shown", { ref: x.reference })}` : ""}</Text>
            </View>
            <Text style={{ fontSize: font.lead, fontWeight: "700", color: colors.text }}>{x.customer_name}</Text>
            {po && <>
              <Text style={{ fontSize: font.small + 1, color: colors.textSecondary }}>{po.supplier_name} · {t("mobile.orders.received", { done: po.lines_fully_received, total: po.lines })}</Text>
              {po.pic_name && <Meta>{t("po.picIs", { name: po.pic_name })}</Meta>}
              {po.late ? <Pill tone="red" icon="alert-circle">{t("mobile.orders.late", { date: formatDate(po.next_expected_on) })}</Pill>
                : <Meta>{po.next_expected_on ? t("mobile.orders.eta", { date: formatDate(po.next_expected_on) }) : t("mobile.orders.noEta")}</Meta>}
            </>}
            {d && <>
              <Text style={{ fontSize: font.small + 1, color: colors.textSecondary }}>{t("mobile.orders.lines", { count: d.lines })}</Text>
              {d.delivery_address && <Meta>{t("do.addressIs", { address: d.delivery_address })}</Meta>}
              {d.planned_on
                ? <Pill tone={d.overdue ? "red" : "blue"} icon={d.overdue ? "alert-circle" : "calendar-outline"} dashed={d.firmness === "tentative"}>{formatDate(d.planned_on)} · {t(`status.${d.firmness}`)}{d.overdue ? ` · ${t("mobile.orders.overdue")}` : ""}</Pill>
                : <Pill tone="amber" icon="calendar-clear-outline">{t("mobile.orders.noDate")}</Pill>}
            </>}
          </PressableCard>
        );
      })}
      {data && <Pager page={page} totalPages={data.pagination.totalPages} onChange={setPage} />}
    </Screen>
  );
}
