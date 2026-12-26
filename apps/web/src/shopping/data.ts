import type { Recipe } from "@ruokarytmi/core";
import type { LoaderFunctionArgs } from "react-router";
import { localDate } from "../plan";
import { type PlanRecord, storage } from "../storage";
import { allRecipes } from "../today/data";

export interface ShoppingData {
  today: string;
  asked: { from: string | null; to: string | null };
  plans: PlanRecord[];
  recipes: Recipe[];
}

export async function shoppingLoader({ request }: LoaderFunctionArgs): Promise<ShoppingData> {
  const params = new URL(request.url).searchParams;
  const [plans, saved] = await Promise.all([storage.list("plans"), storage.list("savedRecipes")]);
  return {
    today: localDate(new Date()),
    asked: { from: params.get("from"), to: params.get("to") },
    plans,
    recipes: allRecipes(saved),
  };
}
