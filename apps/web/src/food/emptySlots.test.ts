import { describe, expect, test } from "vitest";
import { SAMPLES } from "../storage/storage.fixtures";
import { emptySlotsOn } from "./emptySlots";

describe("emptySlotsOn", () => {
  const [day] = SAMPLES.plans.plan.days;
  if (!day) throw new Error("no day");

  test("names the plan's empty slots that the day lacks", () => {
    expect(emptySlotsOn({ days: [day], emptySlots: ["snack"] }, day)).toEqual(["snack"]);
    expect(emptySlotsOn({ days: [day], emptySlots: [] }, day)).toEqual([]);
  });

  test("leaves out a slot the day still has a meal for", () => {
    const plan = { days: [day], emptySlots: ["breakfast" as const, "snack" as const] };
    expect(emptySlotsOn(plan, day)).toEqual(["snack"]);
  });
});
