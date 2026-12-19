import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardCopy, MessageCircle, Share2, X } from 'lucide-react';
import { buildWhatsAppShareUrl } from '../domain/messaging.ts';

interface ShareMessageDialogProps {
  open: boolean;
  message: string;
  contact: string | null;
  onClose: () => void;
}

type CopyState = 'idle' | 'copied' | 'error';

export function ShareMessageDialog({ open, message, contact, onClose }: ShareMessageDialogProps) {
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const firstActionRef = useRef<HTMLButtonElement>(null);

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open) return;
    setCopyState('idle');
    firstActionRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);

    // Lock background scrolling while the sheet is open.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  };

  const handleShare = async () => {
    try {
      await navigator.share({ text: message });
      onClose();
    } catch {
      // The user dismissed the share sheet; keep the dialog open.
    }
  };

  const optionClass =
    'flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 text-left text-sm font-semibold text-stone-800 transition hover:border-brand hover:bg-brand hover:text-white active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

  return createPortal(
    <div
      className="no-print fixed inset-0 z-40 flex animate-fade-in items-end justify-center overscroll-contain bg-stone-900/40 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        className="w-full max-w-sm animate-slide-up rounded-t-3xl bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-lift sm:animate-scale-in sm:rounded-2xl sm:pb-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-1 flex items-start justify-between gap-3">
          <h2 id="share-dialog-title" className="text-base font-bold text-stone-900">
            Send Customer Message
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 rounded-lg p-2 text-stone-500 transition hover:bg-subtle hover:text-stone-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mb-4 line-clamp-3 text-xs leading-relaxed text-stone-500">{message}</p>

        <div className="flex flex-col gap-2">
          <button ref={firstActionRef} type="button" onClick={() => void handleCopy()} className={optionClass}>
            <ClipboardCopy className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {copyState === 'copied'
                ? 'Message copied!'
                : copyState === 'error'
                  ? 'Copy failed — select the text manually'
                  : 'Copy message'}
            </span>
          </button>

          {canShare && (
            <button type="button" onClick={() => void handleShare()} className={optionClass}>
              <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Share to another app…</span>
            </button>
          )}

          <a
            href={buildWhatsAppShareUrl(contact, message)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className={optionClass}
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Open in WhatsApp</span>
          </a>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-3 min-h-[44px] w-full rounded-xl text-sm font-semibold text-stone-500 transition hover:text-stone-800"
        >
          Cancel
        </button>
      </div>
    </div>,
    document.body
  );
}
