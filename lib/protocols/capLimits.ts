import type { AppConfig } from "@/lib/config/config";

export interface CapLimits {
  perVisitorHour: number;
  perVisitorDay: number;
  perSiteDay: number;
}

/** The open demo's question limits, from config. */
export function capLimits(l: AppConfig["limits"]): CapLimits {
  return { perVisitorHour: l.questions_per_visitor_per_hour, perVisitorDay: l.questions_per_visitor_per_day, perSiteDay: l.questions_per_site_per_day };
}
