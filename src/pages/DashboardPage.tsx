import {
  AlertTriangle,
  Calendar,
  CheckSquare,
  ClipboardList,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatDisplayDate, formatDisplayDateTime, STATUS_LABELS } from '../domain/formatters.ts';
import { canConfirmOrder } from '../domain/orderRules.ts';
import { createDemoOrder } from '../domain/sampleOrders.ts';
import type { Order, OrderStatus } from '../shared/schemas.ts';
import { orderRepository } from '../storage/localStorageRepo.ts';

const FILTER_OPTIONS: Array<{ value: OrderStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'ready', label: 'Ready' },
  { value: 'completed', label: 'Completed' },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const list = await orderRepository.listOrders();
    setOrders(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        order.customer_name ?? '',
        order.customer_contact ?? '',
        order.delivery_address ?? '',
        order.summary ?? '',
        ...order.items.map((i) => `${i.description} ${i.variant ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, searchQuery, statusFilter]);

  const handleLoadSample = async () => {
    const demo = createDemoOrder();
    await orderRepository.saveOrder(demo);
    await loadOrders();
    navigate(`/orders/${demo.id}`);
  };

  const handleClearAll = async () => {
    await orderRepository.clearAll();
    setConfirmClearAll(false);
    await loadOrders();
  };

  return (
    <Layout>
      <div className="flex flex-col gap-6">
        {/* Hero / Quick Action */}
        <section className="relative overflow-hidden rounded-3xl bg-brand p-6 text-canvas shadow-lift sm:p-7">
          <div
            className="pointer-events-none absolute inset-0 opacity-90"
            style={{
              backgroundImage:
                'radial-gradient(circle at 85% 0%, rgba(244,211,94,0.22), transparent 45%), radial-gradient(circle at 10% 120%, rgba(255,255,255,0.14), transparent 50%)',
            }}
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-canvas/60">
                Order workspace
              </p>
              <h1 className="text-2xl font-bold leading-tight text-white sm:text-3xl">
                Turn messy messages into tidy orders.
              </h1>
              <p className="text-sm text-canvas/75">
                Paste a customer chat, review the details, and keep every checklist in one place.
              </p>
            </div>
            <Link
              to="/new"
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-warn-accent px-5 py-3 text-sm font-bold text-brand-deep shadow-card transition hover:brightness-105 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span>Paste New Order</span>
            </Link>
          </div>
        </section>

        {/* Search and Status Filters (only shown when orders exist) */}
        {orders.length > 0 && (
          <section className="flex flex-col gap-3" aria-label="Search and filter orders">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <label htmlFor="order-search" className="sr-only">
                Search orders
              </label>
              <input
                id="order-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, item, or location…"
                className="w-full min-h-[44px] rounded-xl border border-stone-200 bg-white/80 py-2 pl-10 pr-4 text-stone-900 shadow-sm placeholder:text-stone-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto rounded-full bg-subtle/70 p-1">
              {FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(opt.value)}
                    className={`min-h-[34px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                      active
                        ? 'bg-white text-brand shadow-sm'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Order List or Empty State */}
        {loading ? (
          <div className="rounded-2xl border border-stone-200 bg-surface p-8 text-center text-sm text-stone-500 shadow-card">
            Loading saved orders…
          </div>
        ) : orders.length === 0 ? (
          <section className="rounded-3xl bg-white/40 p-6 text-center sm:p-10">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-light text-brand ring-8 ring-brand-light/40">
              <ClipboardList className="h-8 w-8" aria-hidden="true" />
            </div>
            <div className="mx-auto max-w-md space-y-2">
              <h2 className="text-lg font-bold text-stone-900">No saved orders yet</h2>
              <p className="text-sm leading-relaxed text-stone-600">
                Copy a WhatsApp order message and paste it here. OrderTidy extracts the items,
                quantities and delivery details into an editable checklist.
              </p>
            </div>
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => void handleLoadSample()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-5 py-2.5 text-sm font-semibold text-stone-700 transition hover:border-stone-300 hover:bg-subtle/60"
              >
                <Sparkles className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Try a Sample Order</span>
              </button>
            </div>
          </section>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-surface p-8 text-center shadow-card">
            <p className="text-sm font-medium text-stone-700">
              No {statusFilter === 'all' ? '' : STATUS_LABELS[statusFilter].toLowerCase() + ' '}
              orders match your search.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-3 text-sm font-semibold text-brand hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-stone-200/60" aria-label="Saved orders">
            {filteredOrders.map((order, index) => {
              const completedCount = order.items.filter((i) => i.is_completed).length;
              const progress =
                order.items.length > 0 ? Math.round((completedCount / order.items.length) * 100) : 0;
              const { blockingIssues } = canConfirmOrder(order);
              const dateLabel =
                formatDisplayDate(order.confirmed_date ?? order.requested_date) ??
                order.requested_date_text ??
                'Date not set';
              const targetHref =
                order.status === 'draft' ? `/orders/${order.id}/review` : `/orders/${order.id}`;

              return (
                <li
                  key={order.id}
                  className="animate-fade-in"
                  style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
                >
                  <Link
                    to={targetHref}
                    className="group -mx-3 block rounded-xl px-3 py-4 transition hover:bg-white/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-base font-bold text-stone-900 group-hover:text-brand">
                            {order.customer_name || 'Unnamed customer'}
                          </h2>
                          <StatusBadge status={order.status} />
                        </div>
                        <p className="line-clamp-2 text-sm text-stone-600">
                          {order.summary ||
                            order.items.map((i) => `${i.quantity ?? '?'} ${i.description}`).join(', ') ||
                            'No items yet'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-stone-600">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                        {dateLabel}
                        {order.confirmed_time ?? order.requested_time
                          ? ` · ${order.confirmed_time ?? order.requested_time}`
                          : ''}
                      </span>

                      {order.delivery_address && (
                        <span className="inline-flex max-w-[220px] items-center gap-1 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                          <span className="truncate">{order.delivery_address}</span>
                        </span>
                      )}

                      {blockingIssues.length > 0 && order.status === 'draft' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-warn-text">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          {blockingIssues.length} detail{blockingIssues.length > 1 ? 's' : ''} needed
                        </span>
                      )}
                    </div>

                    {order.items.length > 0 && (
                      <div className="mt-3 flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                          <div
                            className="h-full rounded-full bg-brand transition-[width] duration-300"
                            style={{ width: `${progress}%` }}
                            aria-hidden="true"
                          />
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium tabular-nums text-stone-500">
                          <CheckSquare className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                          {completedCount}/{order.items.length} ready
                        </span>
                      </div>
                    )}

                    <p className="mt-2 text-[11px] text-stone-400">
                      Updated {formatDisplayDateTime(order.updated_at)}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {/* Clear all local orders (Privacy Control) */}
        {orders.length > 0 && (
          <div className="flex justify-end pt-2">
            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 py-2 text-xs font-medium text-stone-500 transition hover:text-danger-text"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear all saved orders on this device</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-danger-bg/50 px-3 py-2 text-xs">
                <span className="font-medium text-danger-text">Delete all {orders.length} orders?</span>
                <button
                  type="button"
                  onClick={() => void handleClearAll()}
                  className="rounded-lg bg-red-700 px-2.5 py-1 font-semibold text-white hover:bg-red-800"
                >
                  Yes, delete all
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-semibold text-stone-700"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
