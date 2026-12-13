import i18next, { type TFunction } from "i18next";
import { ApiError } from "./api";
import { formatMoney } from "./format";

const DECIMAL = /^-?\d+(\.\d+)?$/;

/** Error params as shown: an amount sent with its currency reads as money ("135,803 VND"), not "135803". */
export function wordParams(params: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const currency = params?.currency;
  if (!params || typeof currency !== "string") return params ?? {};
  const lang = i18next.language === "en" ? "en" : "vi";
  return Object.fromEntries(Object.entries(params).map(([k, v]) => [k, k !== "currency" && typeof v === "string" && DECIMAL.test(v) ? formatMoney(v, currency, lang) : v]));
}

/** Same wording rules as the web app: business reason, then error code, then generic. */
export function errorMessage(t: TFunction, err: unknown): string {
  if (!(err instanceof ApiError)) return t("errors.generic");
  if (err.code.startsWith("network.")) return t(`errors.${err.code}`);
  if (err.reason && t(`errors.reasons.${err.reason}`, { defaultValue: "" })) return t(`errors.reasons.${err.reason}`, wordParams(err.params));
  const text = t(`errors.codes.${err.code.replaceAll(".", "_")}`, { defaultValue: "" }) || t("errors.generic");
  return err.status >= 500 ? `${text} ${t("errors.reference", { id: err.requestId })}` : text;
}

/** Field name (as the API names it, e.g. "contacts[0].email") → message, like the web's fieldErrors. */
export function fieldErrors(t: TFunction, err: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (err instanceof ApiError) {
    for (const f of err.fields) out[f.field] = t(`validation.${f.code}`, { ...wordParams(f.params), defaultValue: t("validation.invalid") });
  }
  return out;
}
