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
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-stone-700 hover:text-brand transition"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Orders</span>
          </Link>
        </div>

        <section className="rounded-2xl border border-stone-200 bg-surface p-5 shadow-sm space-y-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-stone-900">Paste Customer Order</h1>
            <p className="text-sm text-stone-600">
              Copy the customer&apos;s message or follow-up changes from WhatsApp and paste them below.
            </p>
          </div>

          {/* Sample presets */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wide text-stone-500">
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
                  className="min-h-[36px] rounded-full border border-stone-300 bg-subtle/60 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-subtle disabled:opacity-50 transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Textarea & Paste button */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="customer-message" className="text-sm font-semibold text-stone-800">
                Customer message
              </label>
              <button
                type="button"
                disabled={isExtracting}
                onClick={() => void handlePasteFromClipboard()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-subtle disabled:opacity-50 transition"
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Paste from clipboard</span>
              </button>
            </div>

            {pasteFeedback && (
              <p className="text-xs text-warn-text bg-warn-bg rounded-lg px-3 py-2" role="status">
                {pasteFeedback}
              </p>
            )}

            <textarea
              id="customer-message"
              rows={7}
              value={text}
              disabled={isExtracting}
              onChange={(e) => {
                setText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Example: Hi Ama, it's Efua. I want 24 vanilla cupcakes for Saturday 2pm at East Legon. Actually make them red velvet instead..."
              className="w-full min-h-[190px] rounded-xl border border-stone-300 bg-white p-3.5 text-stone-900 placeholder:text-stone-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-stone-50"
            />

            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-500">
                Includes corrections? Paste all relevant messages together.
              </span>
              <span className={isTooLong ? 'font-semibold text-danger-text' : 'text-stone-500'}>
                {trimmedLength.toLocaleString()} / {MAX_ORDER_TEXT_LENGTH.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Privacy Guidance */}
          <div className="flex items-start gap-2.5 rounded-xl bg-subtle/80 px-3.5 py-3 text-xs text-stone-700">
            <ShieldCheck className="h-4 w-4 shrink-0 text-brand mt-0.5" aria-hidden="true" />
            <p>
              <strong>Privacy note:</strong> Make sure you have permission to use customer details
              you submit, and avoid pasting sensitive IDs or payment numbers. Pasted text is sent
              to our AI extractor to structure the order and saved only in this browser.
            </p>
          </div>

          {/* Error state (preserves input text) */}
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-danger-bg p-3.5 text-sm text-danger-text space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-medium">{errorMsg}</p>
              </div>
              {canRetry && (
                <button
                  type="button"
                  onClick={() => void handleExtract()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-900 transition"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry Extraction</span>
                </button>
              )}
            </div>
          )}

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={isExtracting || isTooLong}
              onClick={() => void handleExtract()}
              className="w-full sm:w-auto inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover disabled:opacity-60 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>Extracting order details...</span>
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
              className="min-h-[44px] text-sm font-semibold text-stone-600 hover:text-brand underline underline-offset-2 transition"
            >
              Or enter order manually
            </button>
          </div>
        </section>
      </div>
    </Layout>
  );
}
