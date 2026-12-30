import { habitStatuses, type HabitStatus } from "@/db/schema/habits";
import { statusLabels } from "@/lib/habits/status";

export function HabitStatusSelect({ label, value, onChange, disabled }: {
  label: string;
  value: HabitStatus | "scheduled";
  onChange: (value: HabitStatus) => void;
  disabled?: boolean;
}) {
  return (
    <select aria-label={label} className="min-w-0 max-w-full" value={value} disabled={disabled}
      onChange={event => onChange(event.target.value as HabitStatus)}>
      {value === "scheduled" && <option value="scheduled" disabled>Zakazana</option>}
      {habitStatuses.map(status => (
        <option key={status} value={status}>
          {value === "scheduled" && status === "active" ? "Aktiviraj danas" : statusLabels[status]}
        </option>
      ))}
    </select>
  );
}
