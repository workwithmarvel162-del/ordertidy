import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  MessageSquareText,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { IssueBanner } from '../components/IssueBanner.tsx';
import { Layout } from '../components/Layout.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { generateId } from '../domain/id.ts';
import {
  applyOrderEdits,
  canConfirmOrder,
  evaluateOrderIssues,
  transitionOrderStatus,
} from '../domain/orderRules.ts';
import {
  composeTimeSelectValue,
  getMinuteOptions,
  HOUR_OPTIONS,
  parseTimeSelectParts,
  type TimePeriod,
} from '../domain/time.ts';
import type { FulfillmentType, Order, OrderItem } from '../shared/schemas.ts';
import { orderRepository } from '../storage/localStorageRepo.ts';

export function ReviewOrderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [originalOrder, setOriginalOrder] = useState<Order | null>(null);
  const [draft, setDraft] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSourceMobile, setShowSourceMobile] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [newInstruction, setNewInstruction] = useState('');
  const [timePeriod, setTimePeriod] = useState<TimePeriod>('AM');
  const [timeMinute, setTimeMinute] = useState<string>('00');
  const [notesDraftByItemId, setNotesDraftByItemId] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      const found = await orderRepository.getOrder(id);
      if (!active) return;
      if (found) {
        const evaluated = { ...found, issues: evaluateOrderIssues(found) };
        setOriginalOrder(found);
        setDraft(evaluated);
        const initialParts = parseTimeSelectParts(found.confirmed_time ?? found.requested_time);
        setTimePeriod(initialParts.period);
        setTimeMinute(initialParts.minute);
        const initialNotes: Record<string, string> = {};
        for (const item of evaluated.items) {
          initialNotes[item.id] = item.notes.join(', ');
        }
        setNotesDraftByItemId(initialNotes);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [id]);

  const evaluatedDraft = useMemo(() => {
    if (!draft) return null;
    return {
      ...draft,
      issues: evaluateOrderIssues(draft),
    };
  }, [draft]);

  const confirmGate = useMemo(() => {
    if (!evaluatedDraft) return { ok: false, blockingIssues: [] };
    return canConfirmOrder(evaluatedDraft);
  }, [evaluatedDraft]);

  const updateDraft = (updater: (prev: Order) => Order) => {
    setActionError(null);
    setDraft((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      return { ...next, issues: evaluateOrderIssues(next) };
    });
  };

  const handleResolveAiIssue = (issueId: string) => {
    updateDraft((prev) => ({
      ...prev,
      issues: prev.issues.map((iss) =>
        iss.id === issueId ? { ...iss, resolved: true } : iss
      ),
    }));
  };

  const updateItem = (itemId: string, patch: Partial<OrderItem>) => {
    updateDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    }));
  };

  const addItem = () => {
    if (!draft) return;
    const newId = generateId();
    setNotesDraftByItemId((prev) => ({ ...prev, [newId]: '' }));
    updateDraft((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: newId,
          order_id: prev.id,
          description: '',
          quantity: null,
          unit: null,
          variant: null,
          notes: [],
          is_completed: false,
          needs_recheck: false,
        },
      ],
    }));
  };

  const removeItem = (itemId: string) => {
    setNotesDraftByItemId((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    updateDraft((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== itemId),
    }));
  };

  const addSpecialInstruction = () => {
    const trimmed = newInstruction.trim();
    if (!trimmed) return;
    updateDraft((prev) => ({
      ...prev,
      special_instructions: [...prev.special_instructions, trimmed],
    }));
    setNewInstruction('');
  };

  const sanitizeForSave = (order: Order): Order => ({
    ...order,
    items: order.items
      .map((item) => ({
        ...item,
        description: item.description.trim() || 'Unnamed item',
        notes: item.notes.map((n) => n.trim()).filter(Boolean),
      })),
  });

  const handleSaveDraftOrChanges = async () => {
    if (!evaluatedDraft || !originalOrder) return;
    try {
      const cleaned = sanitizeForSave(evaluatedDraft);
      const { order: withEdits } = applyOrderEdits(originalOrder, cleaned);

      if (originalOrder.status !== 'draft') {
        const check = canConfirmOrder(withEdits);
        if (!check.ok) {
          setActionError(
            check.blockingIssues[0]?.description ??
              'Please fill in required item quantities and delivery details before saving.'
          );
          return;
        }
      }

      await orderRepository.saveOrder(withEdits);
      navigate(`/orders/${withEdits.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save order.');
    }
  };

  const handleConfirmOrder = async () => {
    if (!evaluatedDraft || !originalOrder) return;
    try {
      const cleaned = sanitizeForSave(evaluatedDraft);
      const { order: withEdits } = applyOrderEdits(originalOrder, cleaned);
      const result = transitionOrderStatus(withEdits, 'confirmed');
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      await orderRepository.saveOrder(result.order);
      navigate(`/orders/${result.order.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to confirm order.');
    }
  };

  if (loading) {
    return (
      <Layout wide>
        <div className="rounded-2xl border border-stone-200 bg-surface p-8 text-center text-sm text-stone-500">
          Loading order review...
        </div>
      </Layout>
    );
  }

  if (!evaluatedDraft || !originalOrder) {
    return (
      <Layout>
        <div className="rounded-2xl border border-stone-200 bg-surface p-8 text-center space-y-3">
          <h1 className="text-lg font-bold">Order not found</h1>
          <Link to="/" className="text-sm font-semibold text-brand hover:underline">
            Return to Dashboard
          </Link>
        </div>
      </Layout>
    );
  }

  const isAlreadyConfirmedOrLater = originalOrder.status !== 'draft';
  const prepStarted =
    originalOrder.status === 'in_progress' || originalOrder.status === 'ready';

  return (
    <Layout wide>
      <div className="space-y-5 pb-24">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link
            to={isAlreadyConfirmedOrLater ? `/orders/${evaluatedDraft.id}` : '/'}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-stone-700 hover:text-brand transition"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{isAlreadyConfirmedOrLater ? 'Back to Order' : 'Back to Orders'}</span>
          </Link>
          <StatusBadge status={evaluatedDraft.status} />
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand/60">
            Step 2 · Review
          </p>
          <h1 className="text-xl font-bold text-stone-900">
            {isAlreadyConfirmedOrLater ? 'Edit Order Details' : 'Review Extracted Order'}
          </h1>
          <p className="text-sm text-stone-600">
            Verify every detail against the original message before confirming.
          </p>
        </div>

        {prepStarted && (
          <div className="rounded-2xl border border-warn-accent bg-warn-bg px-4 py-3 text-sm text-warn-text">
            <strong>Preparation has started:</strong> Changing or adding items will flag them to be
            re-checked on the preparation checklist.
          </div>
        )}

        {/* Mobile Collapsible Source Message */}
        <div className="lg:hidden rounded-xl bg-subtle/50 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSourceMobile((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-stone-800 min-h-[48px]"
          >
            <span className="inline-flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-brand" aria-hidden="true" />
              Original Customer Message
            </span>
            {showSourceMobile ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {showSourceMobile && (
            <div className="border-t border-stone-200 bg-white/80 px-4 py-3 text-sm whitespace-pre-wrap text-stone-700">
              {evaluatedDraft.source_text}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Review Form */}
          <div className="lg:col-span-7 space-y-5">
            <IssueBanner
              issues={evaluatedDraft.issues}
              onResolveIssue={handleResolveAiIssue}
            />

            {/* Customer Details */}
            <section className="space-y-4 border-t border-stone-200/60 pt-6 first:border-0 first:pt-0">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">Customer Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="customer_name" className="block text-xs font-semibold text-stone-700 mb-1">
                    Customer Name
                  </label>
                  <input
                    id="customer_name"
                    type="text"
                    value={evaluatedDraft.customer_name ?? ''}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        customer_name: e.target.value.trim() ? e.target.value : null,
                      }))
                    }
                    placeholder="e.g. Efua Mensah"
                    className="w-full min-h-[44px] rounded-xl border border-stone-200 bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
                  />
                </div>

                <div>
                  <label htmlFor="customer_contact" className="block text-xs font-semibold text-stone-700 mb-1">
                    Phone / Contact
                  </label>
                  <input
                    id="customer_contact"
                    type="text"
                    value={evaluatedDraft.customer_contact ?? ''}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        customer_contact: e.target.value.trim() ? e.target.value : null,
                      }))
                    }
                    placeholder="e.g. 024 555 0192"
                    className="w-full min-h-[44px] rounded-xl border border-stone-200 bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
                  />
                </div>
              </div>
            </section>

            {/* Fulfillment Details */}
            <section className="space-y-4 border-t border-stone-200/60 pt-6 first:border-0 first:pt-0">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">Fulfillment & Timing</h2>

              <div>
                <span className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Fulfillment Type
                </span>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-subtle/70 p-1">
                  {(['delivery', 'pickup', 'unknown'] as FulfillmentType[]).map((type) => {
                    const active = evaluatedDraft.fulfillment_type === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updateDraft((prev) => ({ ...prev, fulfillment_type: type }))
                        }
                        className={`min-h-[42px] rounded-lg px-3 text-sm font-semibold capitalize transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                          active
                            ? 'bg-white text-brand shadow-sm'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {type}
                      </button>
                    );
                  })}
                </div>
              </div>

              {evaluatedDraft.requested_date_text && (
                <div className="rounded-xl bg-subtle/80 px-3.5 py-2.5 text-xs text-stone-700">
                  <strong>Customer&apos;s wording:</strong> &ldquo;{evaluatedDraft.requested_date_text}&rdquo;
                  {evaluatedDraft.requested_time ? ` (${evaluatedDraft.requested_time})` : ''}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="confirmed_date" className="block text-xs font-semibold text-stone-700 mb-1">
                    {evaluatedDraft.fulfillment_type === 'pickup'
                      ? 'Confirmed Pickup Date *'
                      : evaluatedDraft.fulfillment_type === 'delivery'
                        ? 'Confirmed Delivery Date *'
                        : 'Confirmed Calendar Date *'}
                  </label>
                  <input
                    id="confirmed_date"
                    type="date"
                    value={evaluatedDraft.confirmed_date ?? evaluatedDraft.requested_date ?? ''}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        confirmed_date: e.target.value || null,
                      }))
                    }
                    className="w-full min-h-[44px] rounded-xl border border-stone-200 bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
                  />
                </div>

                {(() => {
                  const effectiveTime =
                    evaluatedDraft.confirmed_time ?? evaluatedDraft.requested_time;
                  const parsedTime = parseTimeSelectParts(effectiveTime);
                  const activeHour = parsedTime.hour;
                  const activeMinute = activeHour ? parsedTime.minute : timeMinute;
                  const activePeriod = effectiveTime ? parsedTime.period : timePeriod;
                  const minuteChoices = getMinuteOptions(activeMinute);

                  return (
                    <div>
                      <span className="block text-xs font-semibold text-stone-700 mb-1">
                        {evaluatedDraft.fulfillment_type === 'pickup'
                          ? 'Confirmed Pickup Time'
                          : evaluatedDraft.fulfillment_type === 'delivery'
                            ? 'Confirmed Delivery Time'
                            : 'Confirmed Time'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="confirmed_time_hour" className="sr-only">
                          Hour
                        </label>
                        <select
                          id="confirmed_time_hour"
                          value={activeHour}
                          onChange={(e) => {
                            const nextHour = e.target.value;
                            if (!nextHour) {
                              updateDraft((prev) => ({
                                ...prev,
                                confirmed_time: null,
                                requested_time: null,
                              }));
                              return;
                            }
                            updateDraft((prev) => ({
                              ...prev,
                              confirmed_time: composeTimeSelectValue(
                                nextHour,
                                activeMinute,
                                activePeriod
                              ),
                            }));
                          }}
                          className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                        >
                          <option value="">Hour</option>
                          {HOUR_OPTIONS.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>

                        <span className="text-stone-500 font-bold" aria-hidden="true">
                          :
                        </span>

                        <label htmlFor="confirmed_time_minute" className="sr-only">
                          Minute
                        </label>
                        <select
                          id="confirmed_time_minute"
                          value={activeMinute}
                          onChange={(e) => {
                            const nextMinute = e.target.value;
                            setTimeMinute(nextMinute);
                            if (activeHour) {
                              updateDraft((prev) => ({
                                ...prev,
                                confirmed_time: composeTimeSelectValue(
                                  activeHour,
                                  nextMinute,
                                  activePeriod
                                ),
                              }));
                            }
                          }}
                          className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                        >
                          {minuteChoices.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>

                        <label htmlFor="confirmed_time_period" className="sr-only">
                          AM or PM
                        </label>
                        <select
                          id="confirmed_time_period"
                          value={activePeriod}
                          onChange={(e) => {
                            const nextPeriod: TimePeriod =
                              e.target.value === 'PM' ? 'PM' : 'AM';
                            setTimePeriod(nextPeriod);
                            if (activeHour) {
                              updateDraft((prev) => ({
                                ...prev,
                                confirmed_time: composeTimeSelectValue(
                                  activeHour,
                                  activeMinute,
                                  nextPeriod
                                ),
                              }));
                            }
                          }}
                          className="w-20 shrink-0 min-h-[44px] rounded-xl border border-stone-300 bg-white px-2.5 py-2 font-semibold text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                        >
                          <option value="AM">AM</option>
                          <option value="PM">PM</option>
                        </select>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {evaluatedDraft.fulfillment_type !== 'pickup' && (
                <div>
                  <label htmlFor="delivery_address" className="block text-xs font-semibold text-stone-700 mb-1">
                    Delivery Address / Landmark{' '}
                    {evaluatedDraft.fulfillment_type === 'delivery' ? '*' : ''}
                  </label>
                  <input
                    id="delivery_address"
                    type="text"
                    value={evaluatedDraft.delivery_address ?? ''}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        delivery_address: e.target.value.trim() ? e.target.value : null,
                      }))
                    }
                    placeholder="e.g. East Legon, near A&C Mall"
                    className="w-full min-h-[44px] rounded-xl border border-stone-200 bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
                  />
                </div>
              )}
            </section>

            {/* Line Items */}
            <section className="space-y-4 border-t border-stone-200/60 pt-6 first:border-0 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">
                  Order Items ({evaluatedDraft.items.length})
                </h2>
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-light/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Item</span>
                </button>
              </div>

              {evaluatedDraft.items.length === 0 ? (
                <p className="text-sm text-danger-text bg-danger-bg/50 rounded-xl p-3">
                  No items in this order. Tap &ldquo;Add Item&rdquo; to add one.
                </p>
              ) : (
                <div className="space-y-4">
                  {evaluatedDraft.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="space-y-3 border-t border-stone-100 pt-4 first:border-0 first:pt-0"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wide text-stone-500">
                          Item {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label={`Remove item ${idx + 1}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-stone-500 hover:bg-danger-bg hover:text-danger-text transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>

                      <div>
                        <label
                          htmlFor={`item-desc-${item.id}`}
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          Product / Description *
                        </label>
                        <input
                          id={`item-desc-${item.id}`}
                          type="text"
                          value={item.description}
                          onChange={(e) => updateItem(item.id, { description: e.target.value })}
                          placeholder="e.g. Cupcakes"
                          className="w-full min-h-[44px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <div>
                          <label
                            htmlFor={`item-qty-${item.id}`}
                            className="block text-xs font-semibold text-stone-700 mb-1"
                          >
                            Qty *
                          </label>
                          <input
                            id={`item-qty-${item.id}`}
                            type="number"
                            min="0.01"
                            step="any"
                            value={item.quantity ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '') {
                                updateItem(item.id, { quantity: null });
                                return;
                              }
                              const num = Number(val);
                              updateItem(item.id, {
                                quantity: Number.isFinite(num) && num > 0 ? num : null,
                              });
                            }}
                            placeholder="?"
                            className={`w-full min-h-[44px] rounded-xl border bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 ${
                              item.quantity === null ? 'border-red-400 bg-red-50/40' : 'border-stone-300'
                            }`}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`item-unit-${item.id}`}
                            className="block text-xs font-semibold text-stone-700 mb-1"
                          >
                            Unit
                          </label>
                          <input
                            id={`item-unit-${item.id}`}
                            type="text"
                            value={item.unit ?? ''}
                            onChange={(e) =>
                              updateItem(item.id, {
                                unit: e.target.value.trim() ? e.target.value : null,
                              })
                            }
                            placeholder="pcs, box"
                            className="w-full min-h-[44px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`item-variant-${item.id}`}
                            className="block text-xs font-semibold text-stone-700 mb-1"
                          >
                            Variant
                          </label>
                          <input
                            id={`item-variant-${item.id}`}
                            type="text"
                            value={item.variant ?? ''}
                            onChange={(e) =>
                              updateItem(item.id, {
                                variant: e.target.value.trim() ? e.target.value : null,
                              })
                            }
                            placeholder="Red Velvet"
                            className="w-full min-h-[44px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor={`item-notes-${item.id}`}
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          Item Notes (comma-separated)
                        </label>
                        <input
                          id={`item-notes-${item.id}`}
                          type="text"
                          value={notesDraftByItemId[item.id] ?? item.notes.join(', ')}
                          onChange={(e) => {
                            const rawText = e.target.value;
                            setNotesDraftByItemId((prev) => ({
                              ...prev,
                              [item.id]: rawText,
                            }));
                            updateItem(item.id, {
                              notes: rawText
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            });
                          }}
                          placeholder="e.g. Less sugar, gold topper"
                          className="w-full min-h-[44px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Special Instructions */}
            <section className="space-y-3 border-t border-stone-200/60 pt-6">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">Special Instructions</h2>

              {evaluatedDraft.special_instructions.length > 0 && (
                <ul className="space-y-2">
                  {evaluatedDraft.special_instructions.map((instr, i) => (
                    <li
                      key={`${instr}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-xl bg-subtle/60 px-3 py-2 text-sm text-stone-800"
                    >
                      <span>{instr}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            special_instructions: prev.special_instructions.filter(
                              (_, idx) => idx !== i
                            ),
                          }))
                        }
                        aria-label="Remove instruction"
                        className="text-xs font-semibold text-stone-500 hover:text-danger-text px-2 py-1"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex gap-2">
                <label htmlFor="new-instruction" className="sr-only">
                  Add special instruction
                </label>
                <input
                  id="new-instruction"
                  type="text"
                  value={newInstruction}
                  onChange={(e) => setNewInstruction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSpecialInstruction();
                    }
                  }}
                  placeholder="Add an instruction (e.g. Call on arrival)..."
                  className="flex-1 min-h-[44px] rounded-xl border border-stone-300 px-3 py-2 text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <button
                  type="button"
                  onClick={addSpecialInstruction}
                  className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-subtle transition"
                >
                  Add
                </button>
              </div>
            </section>
          </div>

          {/* Desktop Sticky Original Message Panel */}
          <aside className="hidden lg:block lg:col-span-5 sticky top-20 space-y-3 rounded-xl bg-subtle/40 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
              <MessageSquareText className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Original Customer Message</span>
            </div>
            <p className="text-xs text-stone-500">
              Always kept visible so you can verify quantities, variants, and changes.
            </p>
            <div className="rounded-xl bg-subtle/70 p-4 text-sm whitespace-pre-wrap text-stone-800 leading-relaxed max-h-[60vh] overflow-y-auto">
              {evaluatedDraft.source_text}
            </div>
          </aside>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-danger-bg px-4 py-3 text-sm font-medium text-danger-text"
          >
            {actionError}
          </div>
        )}

        {/* Sticky Bottom Action Bar */}
        <div className="fixed bottom-0 inset-x-0 z-20 border-t border-stone-200/60 bg-canvas/85 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto max-w-5xl flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => void handleSaveDraftOrChanges()}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
                isAlreadyConfirmedOrLater
                  ? 'bg-brand text-white shadow-card hover:bg-brand-hover'
                  : 'border border-stone-300 bg-white text-stone-800 hover:bg-subtle'
              }`}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{isAlreadyConfirmedOrLater ? 'Save Changes' : 'Save Draft'}</span>
            </button>

            {!isAlreadyConfirmedOrLater && (
              <button
                type="button"
                disabled={!confirmGate.ok}
                onClick={() => void handleConfirmOrder()}
                title={
                  !confirmGate.ok
                    ? 'Resolve all critical issues before confirming'
                    : 'Confirm order'
                }
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Confirm Order</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
