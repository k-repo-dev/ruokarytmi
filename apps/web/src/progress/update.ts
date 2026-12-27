import { weeklyRecompute } from "@ruokarytmi/core";
import type { PhaseRecord, PlanRecord, ProfileRecord, WeighInRecord } from "../storage";

/**
 * The weekly update for a plan week that starts today (E8): the transition schedule moves one
 * week (E4), and with enough weigh-ins the profile takes their 7-day average as its weight. Null
 * when there is nothing to update: no plan started before today, or today's update is done.
 */
export function weeklyUpdate(input: {
  profile: ProfileRecord;
  phase: PhaseRecord;
  plans: PlanRecord[];
  weighIns: WeighInRecord[];
  today: string;
}): { profile: ProfileRecord; phase: PhaseRecord } | null {
  const { profile, phase, plans, weighIns, today } = input;
  if (phase.lastUpdate?.date === today || !plans.some((p) => p.weekStart < today)) return null;
  const result = weeklyRecompute(profile.profile, weighIns, today);
  return {
    profile: result.recomputed
      ? { ...profile, profile: { ...profile.profile, weightKg: result.weightKg } }
      : profile,
    phase: {
      ...phase,
      weekIndex: Math.min(phase.weekIndex + 1, phase.schedule.length - 1),
      lastUpdate: { date: today, recomputed: result.recomputed },
    },
  };
}
