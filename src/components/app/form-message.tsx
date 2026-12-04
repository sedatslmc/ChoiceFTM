import { Alert } from "@/components/ui/alert";
import type { ActionState } from "@/lib/validation/common";

export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>;
}
