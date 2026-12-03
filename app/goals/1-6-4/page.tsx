import { GoalMethodPlan } from "../_components/goal-method/GoalMethodPlan";
import { parsePlanYear } from "../_components/goal-method/plan";

export default async function GoalMethodPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const { year } = await searchParams;
  return <GoalMethodPlan year={parsePlanYear(year)} />;
}
