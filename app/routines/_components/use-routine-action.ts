"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { RoutineCommand } from "@/lib/routines/model";
import { changeRoutine } from "../actions";

export function useRoutineAction() {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(command: RoutineCommand, message?: string, onSuccess?: () => void) {
    setError(null);
    start(async () => {
      try {
        const result = await changeRoutine(command);
        if (result.error) {
          setError(result.error);
          return;
        }
        if (message) toast.success(message);
        onSuccess?.();
      } catch {
        setError("Čuvanje nije potvrđeno. Proveri vezu i pokušaj ponovo.");
      }
    });
  }

  return { error, pending, run };
}
