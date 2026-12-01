import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../lib/i18n";
import { useApi } from "../lib/useApi";
import { formatDate } from "../lib/format";
import type { ServiceVisit } from "../lib/api-types";
import { AppHeader, DataFreshness, EmptyState, ListSkeleton, Meta, PageHeader, Pill, PressableCard, Screen, colors, font, space } from "./ui";

/** A visit's status in words, icon and colour (never colour alone). */
export function VisitPill({ v }: { v: ServiceVisit }) {
  const { t } = useT();
  if (v.status === "planned" && v.overdue) return <Pill tone="red" icon="alert-circle">{t("service.overdue")}</Pill>;
  if (v.status === "done") return <Pill tone="green" icon="checkmark-circle">{t(`service.status.${v.status}`)}</Pill>;
  return <Pill tone={v.status === "planned" ? "blue" : "gray"} icon={v.status === "planned" ? "time-outline" : undefined}>{t(`service.status.${v.status}`)}</Pill>;
}

/**
 * The visits list: a technician's own (their home screen), or every planned one for planners.
 * Each opens the visit, where it is recorded with photos of the signed report.
 */
export function VisitList({ mine, header }: { mine: boolean; header?: ReactNode }) {
  const { t } = useT();
  const { data, error, fetchedAt, loading, refreshing, offline, reload } = useApi<ServiceVisit[]>(`/service-visits?status=planned${mine ? "&mine=1" : ""}`);
  // Planners reach this list from home (a pushed screen with a back button); technicians have it as home.
  const top = header ?? (mine
    ? <PageHeader title={t("service.title")} subtitle={t("service.mineHint")} />
    : <AppHeader title={t("service.title")} subtitle={t("service.allHint")} backLabel={t("common.back")} onBack={() => router.back()} />);
  return (
    <Screen refreshing={refreshing} onRefresh={reload} header={top} topInset={!header}>
      {header && <Meta>{t(mine ? "service.mineHint" : "service.allHint")}</Meta>}
      <DataFreshness data={data} error={error} fetchedAt={fetchedAt} offline={offline} onRetry={reload} />
      {loading && !data && <ListSkeleton />}
      {data?.length === 0 && <EmptyState icon="construct-outline" title={t(mine ? "service.noneMine" : "service.none")} />}
      {data?.map((v) => (
        <PressableCard key={v.id} testID={`visit-${v.number}`} onPress={() => router.push(`/(app)/visit/${v.id}`)}>
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center", flexWrap: "wrap" }}>
            <VisitPill v={v} />
            {v.urgency === "urgent" && <Pill tone="amber" icon="flash">{t("service.urgent")}</Pill>}
            <View style={{ flex: 1 }} />
            <Text style={{ fontSize: font.caption, color: colors.muted, fontWeight: "600" }}>{v.number}</Text>
          </View>
          <Text style={{ fontSize: font.lead, fontWeight: "700", color: colors.text }}>{v.customer_name}</Text>
          {v.location && (
            <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
              <Ionicons name="location-outline" size={16} color={colors.muted} style={{ marginTop: 2 }} />
              <Text style={{ flex: 1, fontSize: font.small + 1, color: colors.textSecondary }}>{v.location}</Text>
            </View>
          )}
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <Ionicons name="calendar-outline" size={16} color={colors.muted} />
            <Meta>{v.planned_on ? formatDate(v.planned_on) : t("service.noDate")} · {t(`service.kinds.${v.kind}`)}</Meta>
          </View>
          {v.lines.map((l) => <Text key={l.contract_line_id} style={{ fontSize: font.small + 1, color: colors.text }}>{l.name_on_contract}</Text>)}
          {v.description && <Text numberOfLines={3} style={{ fontSize: font.small + 1, color: colors.textSecondary }}>{v.description}</Text>}
          {!mine && (
            <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
              <Ionicons name={v.assignee_name ? "person-outline" : "person-add-outline"} size={16} color={v.assignee_name ? colors.muted : colors.warning} />
              <Meta tone={v.assignee_name ? undefined : "warning"}>{v.assignee_name ?? t("service.unassigned")}</Meta>
            </View>
          )}
        </PressableCard>
      ))}
    </Screen>
  );
}
