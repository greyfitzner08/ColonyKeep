import type { TrapEquipmentStatus, TrapEquipmentType } from "@/lib/types";

export const TRAP_EQUIPMENT_TYPES: { value: TrapEquipmentType; label: string }[] = [
  { value: "gravity_trap", label: "Gravity Trap" },
  { value: "drop_trap", label: "Drop Trap" },
  { value: "transfer_trap", label: "Transfer Trap" },
  { value: "set_over_trap", label: "Set Over Trap" },
  { value: "spring_load_trap", label: "Spring Load Trap" },
  { value: "microchip_scanner", label: "Microchip Scanner" },
  { value: "trap_divider", label: "Trap Divider" },
  { value: "other", label: "Other" },
];

export const TRAP_EQUIPMENT_STATUSES: { value: TrapEquipmentStatus; label: string }[] = [
  { value: "available", label: "Available" },
  { value: "loaned", label: "Loaned Out" },
  { value: "maintenance", label: "Maintenance" },
  { value: "retired", label: "Retired" },
];

export const EQUIPMENT_STATUS_COLORS: Record<TrapEquipmentStatus, string> = {
  available: "bg-success-muted text-success-muted-foreground border-success-border",
  loaned: "bg-warning-muted text-warning-muted-foreground border-warning-border",
  maintenance: "bg-warning-muted text-warning-muted-foreground border-warning-border",
  retired: "bg-muted text-muted-foreground border-border",
};

export function equipmentTypeLabel(type: TrapEquipmentType): string {
  return TRAP_EQUIPMENT_TYPES.find((entry) => entry.value === type)?.label ?? type;
}

export function equipmentStatusLabel(status: TrapEquipmentStatus): string {
  return TRAP_EQUIPMENT_STATUSES.find((entry) => entry.value === status)?.label ?? status;
}
