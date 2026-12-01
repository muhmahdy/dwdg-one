/* How urgent a task is. Optional on a task; every level has its own colour, used wherever the task shows. */
export type Urgency = 'low' | 'medium' | 'high' | 'urgent';

/** Label, tag tint and solid colour. */
export const URGENCY: Record<Urgency, { label: string; tag: string; dot: string }> = {
  low: { label: 'Low', tag: 'bg-[color-mix(in_srgb,#2f6fed_16%,var(--surface))]', dot: 'bg-[#2f6fed]' },
  medium: { label: 'Medium', tag: 'bg-[color-mix(in_srgb,#d9a400_22%,var(--surface))]', dot: 'bg-[#d9a400]' },
  high: { label: 'High', tag: 'bg-[color-mix(in_srgb,#e8700c_20%,var(--surface))]', dot: 'bg-[#e8700c]' },
  urgent: { label: 'Urgent', tag: 'bg-[color-mix(in_srgb,#d92d20_18%,var(--surface))]', dot: 'bg-[#d92d20]' },
};
