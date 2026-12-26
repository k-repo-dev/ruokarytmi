import type { Recipe } from "@ruokarytmi/core";
import type { LoaderFunctionArgs } from "react-router";
import { localDate } from "../plan";
import { type PlanRecord, type ShoppingTickRecord, storage } from "../storage";
import { allRecipes } from "../today/data";

export interface ShoppingData {
  today: string;
  asked: { from: string | null; to: string | null };
  plans: PlanRecord[];
  recipes: Recipe[];
  ticks: ShoppingTickRecord[];
}

export async function shoppingLoader({ request }: LoaderFunctionArgs): Promise<ShoppingData> {
  const params = new URL(request.url).searchParams;
  const [plans, saved, ticks] = await Promise.all([
    storage.list("plans"),
    storage.list("savedRecipes"),
    storage.list("shoppingTicks"),
  ]);
  return {
    today: localDate(new Date()),
    asked: { from: params.get("from"), to: params.get("to") },
    plans,
    recipes: allRecipes(saved),
    ticks,
  };
}
