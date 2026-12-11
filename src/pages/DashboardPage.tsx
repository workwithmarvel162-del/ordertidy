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
      <div className="space-y-6">
        {/* Hero / Quick Action */}
        <section className="rounded-2xl border border-stone-200 bg-surface p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-stone-900">Your Orders</h1>
              <p className="text-sm text-stone-600">
                Turn customer messages into ready-to-use order checklists.
              </p>
            </div>
            <Link
              to="/new"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span>Paste New Order</span>
            </Link>
          </div>
        </section>

        {/* Search and Status Filters (only shown when orders exist) */}
        {orders.length > 0 && (
          <section className="space-y-3" aria-label="Search and filter orders">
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
                placeholder="Search customer, item, or location..."
                className="w-full min-h-[44px] rounded-xl border border-stone-300 bg-white pl-10 pr-4 py-2 text-stone-900 placeholder:text-stone-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatusFilter(opt.value)}
                    className={`min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                      active
                        ? 'bg-brand text-white'
                        : 'border border-stone-300 bg-white text-stone-700 hover:bg-subtle'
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
          <div className="rounded-2xl border border-stone-200 bg-surface p-8 text-center text-sm text-stone-500">
            Loading saved orders...
          </div>
        ) : orders.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-stone-300 bg-surface p-6 sm:p-8 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-light text-brand">
              <ClipboardList className="h-7 w-7" aria-hidden="true" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="text-lg font-bold text-stone-900">No saved orders yet</h2>
              <p className="text-sm text-stone-600">
                Copy a WhatsApp order message from a customer and paste it into OrderTidy to get an
                editable checklist and confirmation reply in seconds.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                to="/new"
                className="w-full sm:w-auto inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-hover transition"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Paste Your First Order</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleLoadSample()}
                className="w-full sm:w-auto inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-stone-300 bg-subtle/70 px-5 py-3 text-sm font-semibold text-stone-800 hover:bg-subtle transition"
              >
                <Sparkles className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Try a Sample Order</span>
              </button>
            </div>
          </section>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-surface p-6 text-center space-y-2">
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
              className="text-sm font-semibold text-brand hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="Saved orders">
            {filteredOrders.map((order) => {
              const completedCount = order.items.filter((i) => i.is_completed).length;
              const { blockingIssues } = canConfirmOrder(order);
              const dateLabel =
                formatDisplayDate(order.confirmed_date ?? order.requested_date) ??
                order.requested_date_text ??
                'Date not set';
              const targetHref =
                order.status === 'draft' ? `/orders/${order.id}/review` : `/orders/${order.id}`;

              return (
                <li key={order.id}>
                  <Link
                    to={targetHref}
                    className="block rounded-2xl border border-stone-200 bg-surface p-4 shadow-sm hover:border-brand/50 hover:shadow transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-base font-bold text-stone-900 truncate">
                            {order.customer_name || 'Unnamed customer'}
                          </h2>
                          <StatusBadge status={order.status} />
                        </div>
                        <p className="text-sm text-stone-600 line-clamp-2">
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
                        <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                          <MapPin className="h-3.5 w-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                          <span className="truncate">{order.delivery_address}</span>
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1">
                        <CheckSquare className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                        {completedCount}/{order.items.length} items checked
                      </span>

                      {blockingIssues.length > 0 && order.status === 'draft' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-warn-text">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          {blockingIssues.length} detail{blockingIssues.length > 1 ? 's' : ''} needed
                        </span>
                      )}
                    </div>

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
          <div className="pt-2 flex justify-end">
            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-danger-text transition py-2"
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
                  className="rounded-lg bg-white px-2.5 py-1 font-semibold text-stone-700 border border-stone-300"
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
