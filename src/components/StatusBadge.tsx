import { STATUS_LABELS } from '../domain/formatters.ts';
import type { OrderStatus } from '../shared/schemas.ts';

const STATUS_STYLES: Record<OrderStatus, string> = {
  draft: 'bg-warn-bg text-warn-text border-warn-accent/60',
  confirmed: 'bg-brand-light text-brand border-brand/25',
  in_progress: 'bg-sky-100 text-sky-900 border-sky-300',
  ready: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  completed: 'bg-stone-200 text-stone-800 border-stone-300',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
