import { localDate } from "../plan";
import {
  type PhaseRecord,
  type PlanRecord,
  type ProfileRecord,
  SINGLE_KEY,
  storage,
  type WeighInRecord,
} from "../storage";

export interface ProgressData {
  today: string;
  profile: ProfileRecord | undefined;
  phase: PhaseRecord | undefined;
  plans: PlanRecord[];
  /** Oldest first. */
  weighIns: WeighInRecord[];
}

export async function progressLoader(): Promise<ProgressData> {
  const [profile, phase, plans, weighIns] = await Promise.all([
    storage.get("profile", SINGLE_KEY),
    storage.get("phase", SINGLE_KEY),
    storage.list("plans"),
    storage.list("weighIns"),
  ]);
  return {
    today: localDate(new Date()),
    profile,
    phase,
    plans,
    weighIns: weighIns.sort((a, b) => (a.date < b.date ? -1 : 1)),
  };
}
