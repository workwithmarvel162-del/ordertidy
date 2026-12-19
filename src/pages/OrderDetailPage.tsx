import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Edit3,
  ExternalLink,
  MapPin,
  MessageSquareText,
  Send,
  Phone,
  Printer,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Layout } from '../components/Layout.tsx';
import { ShareMessageDialog } from '../components/ShareMessageDialog.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import {
  buildGoogleCalendarUrl,
  buildIcsReminderContent,
  canCreateReminder,
  getIcsFilename,
  REMINDER_LEAD_OPTIONS,
} from '../domain/calendarReminder.ts';
import {
  formatChecklistText,
  formatConfirmationMessage,
  formatDisplayDate,
  STATUS_LABELS,
} from '../domain/formatters.ts';
import {
  getAllowedNextStatuses,
  toggleOrderItemCompletion,
  transitionOrderStatus,
} from '../domain/orderRules.ts';
import type { Order, OrderStatus } from '../shared/schemas.ts';
import { orderRepository } from '../storage/localStorageRepo.ts';

const NEXT_PRIMARY_ACTION: Partial<
  Record<OrderStatus, { target: OrderStatus; label: string }>
> = {
  draft: { target: 'confirmed', label: 'Review & Confirm' },
  confirmed: { target: 'in_progress', label: 'Start Preparation' },
  in_progress: { target: 'ready', label: 'Mark Ready for Pickup / Delivery' },
  ready: { target: 'completed', label: 'Mark Completed' },
};

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedType, setCopiedType] = useState<'checklist' | 'message' | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [reminderMinutes, setReminderMinutes] = useState<number>(30);
  const [icsDownloaded, setIcsDownloaded] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      const found = await orderRepository.getOrder(id);
      if (!active) return;
      setOrder(found);
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [id]);

  const checklistText = useMemo(() => (order ? formatChecklistText(order) : ''), [order]);
  const confirmationDraft = useMemo(
    () => (order ? formatConfirmationMessage(order) : ''),
    [order]
  );
  const googleCalendarUrl = useMemo(
    () => (order && canCreateReminder(order) ? buildGoogleCalendarUrl(order) : null),
    [order]
  );

  const handleDownloadIcs = () => {
    if (!order) return;
    const content = buildIcsReminderContent(order, reminderMinutes);
    if (!content) return;
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getIcsFilename(order);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setIcsDownloaded(true);
    setTimeout(() => setIcsDownloaded(false), 3000);
  };

  const handleToggleItem = async (itemId: string) => {
    if (!order) return;
    const updated = toggleOrderItemCompletion(order, itemId);
    setOrder(updated);
    await orderRepository.saveOrder(updated);
  };

  const handleStatusChange = async (target: OrderStatus) => {
    if (!order) return;
    if (order.status === 'draft' && target === 'confirmed') {
      navigate(`/orders/${order.id}/review`);
      return;
    }
    setStatusError(null);
    const result = transitionOrderStatus(order, target);
    if (!result.ok) {
      setStatusError(result.error);
      return;
    }
    setOrder(result.order);
    await orderRepository.saveOrder(result.order);
  };

  const handleCopy = async (kind: 'checklist' | 'message', content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 2500);
    } catch {
      setStatusError('Could not copy automatically — please copy the text manually.');
    }
  };

  const handleDelete = async () => {
    if (!order) return;
    await orderRepository.deleteOrder(order.id);
    navigate('/');
  };

  if (loading) {
    return (
      <Layout>
        <div className="rounded-2xl border border-stone-200 bg-surface p-8 text-center text-sm text-stone-500">
          Loading order...
        </div>
      </Layout>
    );
  }

  if (!order) {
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

  const completedCount = order.items.filter((i) => i.is_completed).length;
  const allItemsChecked = order.items.length > 0 && completedCount === order.items.length;
  const recheckCount = order.items.filter((i) => i.needs_recheck).length;
  const primaryAction = NEXT_PRIMARY_ACTION[order.status];
  const allowedStatuses = getAllowedNextStatuses(order.status);

  const displayDate =
    formatDisplayDate(order.confirmed_date ?? order.requested_date) ??
    order.requested_date_text ??
    'Date TBD';
  const displayTime = order.confirmed_time ?? order.requested_time;

  return (
    <Layout>
      <div className="space-y-5 pb-10">
        {/* Top Navigation */}
        <div className="no-print flex items-center justify-between gap-3 flex-wrap">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-stone-700 hover:text-brand transition"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>All Orders</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              to={`/orders/${order.id}/review`}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-subtle transition"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Order</span>
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-subtle transition"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Print / PDF</span>
            </button>
          </div>
        </div>

        {/* Order Summary Header */}
        <section className="space-y-4 border-t border-stone-200/60 pt-6 first:border-0 first:pt-0">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-bold text-stone-900">
                  {order.customer_name || 'Unnamed customer'}
                </h1>
                <StatusBadge status={order.status} />
              </div>
              {order.summary && <p className="text-sm text-stone-600">{order.summary}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-stone-700 pt-1">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
              <span>
                <strong className="capitalize">
                  {order.fulfillment_type === 'unknown' ? 'Fulfillment TBD' : order.fulfillment_type}:
                </strong>{' '}
                {displayDate}
                {displayTime ? ` at ${displayTime}` : ''}
              </span>
            </div>

            {order.customer_contact && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                <span>{order.customer_contact}</span>
              </div>
            )}

            {order.delivery_address && (
              <div className="flex items-center gap-2 sm:col-span-2">
                <MapPin className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                <span>{order.delivery_address}</span>
              </div>
            )}
          </div>

          {order.special_instructions.length > 0 && (
            <div className="rounded-lg bg-warn-bg/60 px-3.5 py-2.5 text-sm text-warn-text">
              <strong className="block text-xs uppercase tracking-wide mb-1">
                Special Instructions
              </strong>
              <ul className="list-disc list-inside space-y-0.5">
                {order.special_instructions.map((instr, i) => (
                  <li key={`${instr}-${i}`}>{instr}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Status Progression Controls */}
          <div className="no-print border-t border-stone-200 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {primaryAction && (
              <button
                type="button"
                onClick={() => void handleStatusChange(primaryAction.target)}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover transition"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{primaryAction.label}</span>
              </button>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <label htmlFor="status-select" className="text-xs font-semibold text-stone-500">
                Change status:
              </label>
              <select
                id="status-select"
                value={order.status}
                onChange={(e) => void handleStatusChange(e.target.value as OrderStatus)}
                className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800"
              >
                <option value={order.status}>{STATUS_LABELS[order.status]}</option>
                {allowedStatuses.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {order.status === 'ready' && (
            <p className="text-xs text-stone-600 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              Order is marked <strong>Ready for Pickup / Delivery</strong>. Mark it{' '}
              <strong>Completed</strong> once handed over to the customer or rider.
            </p>
          )}

          {statusError && (
            <p className="text-xs font-medium text-danger-text bg-danger-bg rounded-lg px-3 py-2">
              {statusError}
            </p>
          )}
        </section>

        {/* Preparation Checklist */}
        <section className="space-y-4 border-t border-stone-200/60 pt-6 first:border-0 first:pt-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">Preparation Checklist</h2>
            <div className="flex items-center gap-2.5">
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-stone-100 sm:w-28" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-brand transition-[width] duration-300"
                  style={{
                    width: `${
                      order.items.length > 0
                        ? Math.round((completedCount / order.items.length) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <span className="text-xs font-semibold tabular-nums text-stone-600">
                {completedCount} of {order.items.length} checked
              </span>
            </div>
          </div>

          {recheckCount > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-warn-accent bg-warn-bg px-3.5 py-2.5 text-xs text-warn-text">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {recheckCount} item{recheckCount > 1 ? 's were' : ' was'} updated after preparation
                began. Please verify and re-check highlighted items.
              </span>
            </div>
          )}

          {allItemsChecked && order.status !== 'completed' && (
            <div className="rounded-xl border border-brand/25 bg-brand-light px-3.5 py-2.5 text-xs font-medium text-brand">
              All items are checked off! When the order is packed, update the status above.
            </div>
          )}

          <ul className="divide-y divide-stone-200/80">
            {order.items.map((item) => (
              <li key={item.id} className="py-2 first:pt-0 last:pb-0">
                <label className="flex min-h-[52px] cursor-pointer items-start gap-3 rounded-xl p-2 transition hover:bg-canvas/70">
                  <input
                    type="checkbox"
                    checked={item.is_completed}
                    onChange={() => void handleToggleItem(item.id)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white text-transparent transition peer-checked:border-brand/30 peer-checked:bg-brand-light peer-checked:text-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/30"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-sm font-semibold ${
                          item.is_completed ? 'line-through text-stone-400' : 'text-stone-900'
                        }`}
                      >
                        {item.description}
                      </span>
                      {item.needs_recheck && (
                        <span className="inline-flex items-center rounded-full bg-warn-bg border border-warn-accent px-2 py-0.5 text-[11px] font-bold text-warn-text">
                          Needs re-check
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-brand-light px-2 py-0.5 font-semibold text-brand">
                        <span className="font-medium text-stone-600">Quantity:</span>
                        {item.quantity ?? 'Not set'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2 py-0.5 font-semibold text-stone-800">
                        <span className="font-medium text-stone-500">Unit:</span>
                        {item.unit ?? 'Not specified'}
                      </span>
                      {item.variant && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-0.5 font-medium text-stone-700">
                          <span className="text-stone-500">Variant:</span>
                          {item.variant}
                        </span>
                      )}
                    </div>

                    {item.notes.length > 0 && (
                      <p className="text-xs text-stone-600">Notes: {item.notes.join(' · ')}</p>
                    )}
                  </div>
                </label>
              </li>
            ))}
          </ul>
        </section>

        {/* Copy & Customer Confirmation Draft */}
        <section className="no-print space-y-4 border-t border-stone-200/60 pt-6 first:border-0 first:pt-0">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">Share & Confirm Manually</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void handleCopy('checklist', checklistText)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:border-brand hover:bg-brand hover:text-white"
            >
              {copiedType === 'checklist' ? (
                <>
                  <Check className="h-4 w-4 text-brand" aria-hidden="true" />
                  <span>Checklist Copied!</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy Checklist</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowShareDialog(true)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:border-brand hover:bg-brand hover:text-white"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Send Customer Message</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-stone-500">
              Customer confirmation draft preview (review before sending in WhatsApp)
            </span>
            <pre className="whitespace-pre-wrap rounded-xl bg-subtle/50 p-3.5 font-sans text-xs text-stone-800 leading-relaxed">
              {confirmationDraft}
            </pre>
          </div>
        </section>

        {/* Order Reminder & Calendar */}
        <section className="no-print space-y-4 border-t border-stone-200/60 pt-6 first:border-0 first:pt-0">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-brand" aria-hidden="true" />
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">Order Reminder &amp; Calendar</h2>
              </div>
              <p className="text-xs text-stone-600">
                Save this verified order to your phone or desktop calendar so your device alerts you on time.
              </p>
            </div>
          </div>

          {order.status === 'draft' ? (
            <div className="rounded-xl border border-warn-accent/60 bg-warn-bg/60 px-3.5 py-3 text-xs text-warn-text flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>Confirm this order first to set a calendar reminder or alert.</span>
              <Link
                to={`/orders/${order.id}/review`}
                className="font-semibold underline underline-offset-2 shrink-0"
              >
                Review &amp; Confirm
              </Link>
            </div>
          ) : !canCreateReminder(order) ? (
            <div className="rounded-xl border border-stone-200 bg-subtle/70 px-3.5 py-3 text-xs text-stone-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>Add a calendar date to this order to create a reminder.</span>
              <Link
                to={`/orders/${order.id}/review`}
                className="font-semibold text-brand underline underline-offset-2 shrink-0"
              >
                Set Date
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-subtle/60 px-3.5 py-3 border border-stone-200/80">
                <div className="text-xs text-stone-700 space-y-0.5">
                  <div className="font-semibold text-stone-900">
                    {displayDate}
                    {displayTime ? ` at ${displayTime}` : ' (All-day reminder)'}
                  </div>
                  <div className="text-stone-500">
                    Includes checklist items, quantities, units, and location.
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label htmlFor="reminder-lead" className="text-xs font-semibold text-stone-700">
                    Remind me:
                  </label>
                  <select
                    id="reminder-lead"
                    value={reminderMinutes}
                    onChange={(e) => setReminderMinutes(Number(e.target.value))}
                    className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    {REMINDER_LEAD_OPTIONS.map((opt) => (
                      <option key={opt.minutes} value={opt.minutes}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-brand/25 bg-brand-light px-4 py-2.5 text-sm font-semibold text-brand transition hover:bg-brand hover:text-white"
                >
                  {icsDownloaded ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Reminder File Saved!</span>
                    </>
                  ) : (
                    <>
                      <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Set Phone / Calendar Alert (.ics)</span>
                    </>
                  )}
                </button>

                {googleCalendarUrl && (
                  <a
                    href={googleCalendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-subtle transition"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    <span>Add to Google Calendar</span>
                  </a>
                )}
              </div>

              <p className="text-[11px] text-stone-500">
                Open the downloaded <code>.ics</code> file on iPhone, Android, or desktop to save
                the event with your chosen reminder alert.
              </p>
            </div>
          )}
        </section>

        {/* Source Text & Delete */}
        <section className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-brand transition"
          >
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            <span>{showSource ? 'Hide original message' : 'View original customer message'}</span>
          </button>

          {!showDeleteConfirm ? (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-danger-text transition"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete Order</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-danger-bg/60 px-3 py-2 text-xs">
              <span className="font-medium text-danger-text">Delete this order?</span>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="rounded-lg bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded-lg bg-white px-3 py-1 font-semibold text-stone-700 border border-stone-300"
              >
                Cancel
              </button>
            </div>
          )}
        </section>

        {showSource && (
          <div className="no-print rounded-2xl border border-stone-200 bg-white p-4 text-sm whitespace-pre-wrap text-stone-700">
            {order.source_text}
          </div>
        )}

        <ShareMessageDialog
          open={showShareDialog}
          message={confirmationDraft}
          contact={order.customer_contact}
          onClose={() => setShowShareDialog(false)}
        />
      </div>
    </Layout>
  );
}
