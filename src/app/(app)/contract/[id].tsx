import { useState } from "react";
import { Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../../../lib/i18n";
import { useSession } from "../../../lib/session";
import { useApi } from "../../../lib/useApi";
import { formatDate, formatDecimal, formatMoney } from "../../../lib/format";
import type { Contract, Documents } from "../../../lib/types";
import { AppHeader, Card, DataFreshness, EmptyState, FlagPill, IconButton, ListSkeleton, Meta, Pill, Progress, Screen, Segmented, colors, font, radius, space } from "../../../components/ui";

type Seg = "lines" | "pos" | "dos";

/** Contract → lines / purchase orders / deliveries, three clearly different labels (AC-21). */
export default function ContractScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useT();
  const { can } = useSession();
  const contract = useApi<Contract>(`/contracts/${id}`);
  const docs = useApi<Documents>(`/contracts/${id}/documents`);
  const [seg, setSeg] = useState<Seg>("lines");
  const n = (v: string) => formatDecimal(v, lang);
  const c = contract.data;
  const reload = () => { contract.reload(); docs.reload(); };
  const note = () => c && router.push({ pathname: "/(app)/note", params: { customer: c.customer_id, contract: c.id } });

  const header = (
    <AppHeader title={c?.number ?? c?.draft_number ?? ""} subtitle={c ? `${c.customer_name} · ${t(`status.${c.status}`)}` : undefined} backLabel={t("common.close")} onBack={() => router.back()}
      right={c && can("contracts.write") ? <IconButton testID="contract-note" icon="create-outline" label={t("mobile.quickNote")} onPress={() => void note()} /> : undefined}>
      {c && (
        <View style={{ flexDirection: "row", gap: space.md }}>
          {[[t("mobile.fact.value"), c.value ? formatMoney(c.value, c.currency, lang) : "—"], [t("mobile.fact.finalDue"), formatDate(c.final_due_on) || "—"], [t("mobile.fact.owner"), c.owner_name]].map(([label, value]) => (
            <View key={label} style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
              <Text numberOfLines={1} style={{ fontSize: font.small + 1, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] }}>{value}</Text>
            </View>
          ))}
        </View>
      )}
      {/* The people on the contract besides its owner (same wording as the web's "Người phụ trách"). */}
      {c && (["after_sales", "sales"] as const).map((fn) => {
        const names = (c.team ?? []).filter((m) => m.function === fn).map((m) => m.name).join(", ");
        return names ? <Text key={fn} testID={`contract-team-${fn}`} style={{ fontSize: 12, color: colors.muted }}>{t(`team.${fn}`)}: <Text style={{ color: colors.text, fontWeight: "600" }}>{names}</Text></Text> : null;
      })}
      {c?.summary && (
        <View style={{ flexDirection: "row", gap: space.sm }}>
          {([[t("contract.stepOrder"), c.summary.fully_ordered, "cart-outline"], [t("contract.stepReceive"), c.summary.fully_received, "download-outline"], [t("contract.stepDeliver"), c.summary.fully_delivered, "car-outline"]] as const).map(([label, done, icon]) => {
            const all = done === c.summary?.lines && done > 0;
            return (
              <View key={label} accessible accessibilityLabel={`${label}: ${done}/${c.summary?.lines}`} style={{ flex: 1, padding: space.sm, borderRadius: radius.md, backgroundColor: all ? colors.successLight : colors.background, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Ionicons name={all ? "checkmark-circle" : icon} size={14} color={all ? colors.success : colors.muted} />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: colors.textSecondary }}>{label}</Text>
                </View>
                <Text style={{ fontSize: font.body, fontWeight: "800", color: all ? colors.success : colors.text, fontVariant: ["tabular-nums"] }}>{done}/{c.summary?.lines}</Text>
              </View>
            );
          })}
        </View>
      )}
      <Segmented value={seg} onChange={setSeg} items={[
        { key: "lines", label: t("mobile.segLines"), count: c?.lines?.length },
        { key: "pos", label: t("mobile.segPOs"), count: docs.data?.purchase_orders.length },
        { key: "dos", label: t("mobile.segDOs"), count: docs.data?.delivery_orders.length },
      ]} />
    </AppHeader>
  );

  return (
    <Screen header={header} refreshing={contract.refreshing} onRefresh={reload}>
      <DataFreshness {...contract} onRetry={reload} />
      {contract.loading && !c && <ListSkeleton />}
      {c && seg === "lines" && c.lines?.map((l) => (
        <Card key={l.contract_line_id}>
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Meta>{t("contracts.colLine")} {l.line_no}</Meta>
              <Text style={{ fontSize: font.body, fontWeight: "700", color: colors.text }}>{l.name_on_contract}</Text>
            </View>
            <FlagPill flag={l.flags[0]} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
            <Meta>{t("mobile.stillToDeliver")}</Meta>
            <Text style={{ fontSize: font.headline - 2, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"] }}>{n(l.remaining)}</Text>
            <Meta>/ {n(l.contract_quantity)} {l.unit}</Meta>
          </View>
          <Progress delivered={l.delivered} received={l.received} total={l.contract_quantity} />
          <Meta>{t("line.delivered")} {n(l.delivered)} · {t("line.available")} {n(l.available)} · {t("line.ordered")} {n(l.ordered)}</Meta>
          <View style={{ borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: space.sm, marginTop: 2, flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
            <Meta>{t("mobile.nextDelivery")}</Meta>
            {l.next_delivery
              ? <Pill tone="blue" icon="calendar-outline" dashed={l.next_delivery.firmness === "tentative"}>{formatDate(l.next_delivery.planned_on)} · {t(`status.${l.next_delivery.firmness}`)}</Pill>
              : l.remaining === "0" ? <Meta>—</Meta> : <Pill tone="amber" icon="calendar-clear-outline">{t("contract.noPlan")}</Pill>}
            <View style={{ flex: 1 }} />
            <Meta>{l.owner_name}</Meta>
          </View>
        </Card>
      ))}
      {c && seg !== "lines" && (
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
          <Ionicons name="information-circle-outline" size={16} color={colors.muted} style={{ marginTop: 2 }} />
          <View style={{ flex: 1 }}><Meta>{seg === "pos" ? t("mobile.poMeaning") : t("mobile.doMeaning")}</Meta></View>
        </View>
      )}
      {c && seg !== "lines" && <DataFreshness {...docs} onRetry={docs.reload} hideTime />}
      {c && seg !== "lines" && docs.loading && !docs.data && <ListSkeleton rows={2} />}
      {c && seg === "pos" && (
        <>
          {docs.data?.purchase_orders.length === 0 && <EmptyState compact icon="cube-outline" title={t("docs.none")} />}
          {docs.data?.purchase_orders.map((po) => (
            <Card key={po.id}>
              <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
                <Pill tone="blue" icon="cube-outline">{t("mobile.poLabel")}</Pill>
                <Text style={{ flex: 1, fontSize: font.body, fontWeight: "700", color: colors.text }}>{po.number}</Text>
                {(po.revision ?? 1) > 1 && <Pill tone="blue">{t("poRevision.badge", { n: po.revision })}</Pill>}
                <Pill tone={po.status === "confirmed" ? (po.fully_received ? "green" : "blue") : "gray"} icon={po.fully_received ? "checkmark-circle" : undefined}>{t(`status.${po.status}`)}</Pill>
              </View>
              <Text style={{ fontSize: font.small + 1, color: colors.textSecondary }}>{po.supplier_name}{po.pic_name ? ` · ${t("po.picIs", { name: po.pic_name })}` : ""}</Text>
              {po.lines.map((pl) => (
                <View key={pl.id} style={{ borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 6 }}>
                  <Meta>{t("contracts.colLine")} {pl.contract_line_no} · {t("docs.receivedOf", { received: n(pl.received), ordered: n(pl.quantity) })} {pl.unit}{pl.expected_on ? ` · ETA ${formatDate(pl.expected_on)}` : ""}</Meta>
                </View>
              ))}
            </Card>
          ))}
        </>
      )}
      {c && seg === "dos" && (
        <>
          {docs.data?.delivery_orders.length === 0 && <EmptyState compact icon="car-outline" title={t("docs.none")} />}
          {docs.data?.delivery_orders.map((d) => (
            <Card key={d.id}>
              <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
                <Pill tone="green" icon="car-outline">{t("mobile.doLabel")}</Pill>
                <Text style={{ flex: 1, fontSize: font.body, fontWeight: "700", color: colors.text }}>{d.number}</Text>
              </View>
              {(d.replaced_by || d.replaces) && <Meta>{d.replaced_by ? t("edit.replacedBy", { number: d.replaced_by }) : t("edit.replaces", { number: d.replaces })}</Meta>}
              {d.delivery_address && <Meta>{t("do.addressIs", { address: d.delivery_address })}</Meta>}
              {d.lines.map((dl) => <Meta key={dl.contract_line_id}>{t("contracts.colLine")} {dl.contract_line_no} · {n(dl.quantity)}</Meta>)}
              {d.status === "confirmed"
                ? <Pill tone="green" icon="checkmark-circle">{t("docs.deliveredOn", { date: formatDate(d.delivered_on) })}</Pill>
                : d.planned_on ? <Pill tone="blue" icon="calendar-outline" dashed={d.firmness === "tentative"}>{formatDate(d.planned_on)} · {t(`status.${d.firmness}`)}</Pill> : <Pill tone="gray">{t("docs.noDate")}</Pill>}
            </Card>
          ))}
        </>
      )}
      {c && (
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", marginTop: space.sm }}>
          <Ionicons name="desktop-outline" size={14} color={colors.subtle} />
          <Text style={{ fontSize: font.caption, color: colors.subtle }}>{t("mobile.webOnly")}</Text>
        </View>
      )}
    </Screen>
  );
}
