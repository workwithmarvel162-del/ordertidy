import {
  AlertCircle,
  ArrowLeft,
  ClipboardPaste,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout.tsx';
import { createBlankOrder, createDraftFromExtraction } from '../domain/orderRules.ts';
import { SAMPLE_MESSAGE_PRESETS } from '../domain/sampleOrders.ts';
import { extractOrderFromText, ExtractApiError } from '../services/extractClient.ts';
import { MAX_ORDER_TEXT_LENGTH, MIN_ORDER_TEXT_LENGTH } from '../shared/schemas.ts';
import { orderRepository } from '../storage/localStorageRepo.ts';

export function CreateOrderPage() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [pasteFeedback, setPasteFeedback] = useState<string | null>(null);

  const trimmedLength = text.trim().length;
  const isTooLong = trimmedLength > MAX_ORDER_TEXT_LENGTH;
  const isTooShort = trimmedLength < MIN_ORDER_TEXT_LENGTH;

  const handlePasteFromClipboard = async () => {
    setPasteFeedback(null);
    if (!navigator.clipboard?.readText) {
      setPasteFeedback('Clipboard paste button is not supported here — tap inside the box and paste directly.');
      return;
    }
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        setPasteFeedback('Your clipboard appears to be empty.');
        return;
      }
      setText(clipText);
      setErrorMsg(null);
    } catch {
      setPasteFeedback('Browser blocked clipboard access — tap inside the box and paste manually.');
    }
  };

  const handleExtract = async () => {
    if (isTooShort) {
      setErrorMsg('Please paste a customer order message (at least 5 characters).');
      setCanRetry(false);
      return;
    }
    if (isTooLong) {
      setErrorMsg(`Message is too long (${trimmedLength} / ${MAX_ORDER_TEXT_LENGTH} characters). Please trim extra chat history.`);
      setCanRetry(false);
      return;
    }

    setIsExtracting(true);
    setErrorMsg(null);
    setCanRetry(false);

    try {
      const extraction = await extractOrderFromText(text);
      const draft = createDraftFromExtraction(text.trim(), extraction);
      await orderRepository.saveOrder(draft);
      navigate(`/orders/${draft.id}/review`);
    } catch (err) {
      if (err instanceof ExtractApiError) {
        setErrorMsg(err.message);
        setCanRetry(err.retryable);
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
        setCanRetry(true);
      } else {
        setErrorMsg('Something went wrong. Your message is preserved—please try again.');
        setCanRetry(true);
      }
    } finally {
      setIsExtracting(false);
    }
  };

  const handleManualFallback = async () => {
    const manualDraft = createBlankOrder(text || 'Manual order entry');
    await orderRepository.saveOrder(manualDraft);
    navigate(`/orders/${manualDraft.id}/review`);
  };

  return (
    <Layout>
      <div className="flex flex-col gap-5">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 self-start text-sm font-semibold text-stone-600 transition hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Orders</span>
        </Link>

        <section className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand/60">
              Step 1 · Paste
            </p>
            <h1 className="text-xl font-bold text-stone-900">Paste Customer Order</h1>
            <p className="text-sm text-stone-600">
              Copy the customer&apos;s message and any follow-up changes from WhatsApp, then paste
              them below.
            </p>
          </div>

          {/* Sample presets */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Or try a sample message
            </span>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_MESSAGE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isExtracting}
                  onClick={() => {
                    setText(preset.text);
                    setErrorMsg(null);
                  }}
                  className="min-h-[36px] rounded-full bg-subtle/70 px-3 py-1.5 text-xs font-semibold text-stone-600 transition hover:bg-brand-light/60 hover:text-brand disabled:opacity-50"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Textarea & Paste button */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="customer-message" className="text-sm font-semibold text-stone-800">
                Customer message
              </label>
              <button
                type="button"
                disabled={isExtracting}
                onClick={() => void handlePasteFromClipboard()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1 text-xs font-semibold text-stone-600 transition hover:bg-subtle disabled:opacity-50"
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Paste from clipboard</span>
              </button>
            </div>

            {pasteFeedback && (
              <p className="rounded-lg bg-warn-bg px-3 py-2 text-xs text-warn-text" role="status">
                {pasteFeedback}
              </p>
            )}

            <textarea
              id="customer-message"
              name="customer-message"
              autoComplete="off"
              rows={7}
              value={text}
              disabled={isExtracting}
              onChange={(e) => {
                setText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Example: Hi Ama, it's Efua. I want 24 vanilla cupcakes for Saturday 2pm at East Legon. Actually make them red velvet instead…"
              className="min-h-[190px] w-full rounded-2xl border border-stone-200 bg-canvas/40 p-3.5 text-stone-900 placeholder:text-stone-400 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-stone-50"
            />

            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-stone-500">
                Includes corrections? Paste all relevant messages together.
              </span>
              <span
                className={`shrink-0 tabular-nums ${
                  isTooLong ? 'font-semibold text-danger-text' : 'text-stone-500'
                }`}
              >
                {trimmedLength.toLocaleString()} / {MAX_ORDER_TEXT_LENGTH.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Privacy Guidance */}
          <div className="flex items-start gap-2.5 rounded-xl bg-subtle/50 px-3.5 py-3 text-xs leading-relaxed text-stone-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            <p>
              <strong className="text-stone-800">Privacy:</strong> make sure you have permission
              to use the customer details you submit, and avoid pasting IDs or payment numbers.
              Text is sent to our AI extractor to structure the order and saved only in this
              browser.
            </p>
          </div>

          {/* Error state (preserves input text) */}
          {errorMsg && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-xl border border-red-200 bg-danger-bg/60 p-3.5 text-sm text-danger-text"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <p className="font-medium">{errorMsg}</p>
              </div>
              {canRetry && (
                <button
                  type="button"
                  onClick={() => void handleExtract()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 self-start rounded-lg bg-red-800 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-900"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry Extraction</span>
                </button>
              )}
            </div>
          )}

          {/* Primary Actions */}
          <div className="flex flex-col justify-between gap-3 border-t border-stone-100 pt-4 sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={isExtracting || isTooLong}
              onClick={() => void handleExtract()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white shadow-card transition hover:bg-brand-hover hover:shadow-lift disabled:opacity-60 sm:w-auto"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>Extracting order details…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                  <span>Generate Order</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isExtracting}
              onClick={() => void handleManualFallback()}
              className="min-h-[44px] text-sm font-semibold text-stone-500 underline underline-offset-2 transition hover:text-brand"
            >
              Or enter order manually
            </button>
          </div>
        </section>
      </div>
    </Layout>
  );
}
