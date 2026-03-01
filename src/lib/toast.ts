import { toast as sonnerToast, type ExternalToast } from 'sonner';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastOptions extends ExternalToast {
  /** Auto-dismiss duration in ms. Default: 4000 for success/info, 6000 for error/warning */
  duration?: number;
}

/**
 * Centralized toast notification helpers.
 * Uses sonner under the hood. The `<Toaster />` component must be mounted in main.tsx.
 */
export const toast = {
  success(message: string, opts?: ToastOptions) {
    return sonnerToast.success(message, { duration: 4000, ...opts });
  },

  error(message: string, opts?: ToastOptions) {
    return sonnerToast.error(message, { duration: 6000, ...opts });
  },

  warning(message: string, opts?: ToastOptions) {
    return sonnerToast.warning(message, { duration: 5000, ...opts });
  },

  info(message: string, opts?: ToastOptions) {
    return sonnerToast.info(message, { duration: 4000, ...opts });
  },

  /** Show a toast with an action button */
  action(message: string, actionLabel: string, onAction: () => void, opts?: ToastOptions) {
    return sonnerToast(message, {
      duration: 8000,
      action: {
        label: actionLabel,
        onClick: onAction,
      },
      ...opts,
    });
  },

  /** Dismiss a specific toast by id, or all toasts */
  dismiss(id?: string | number) {
    sonnerToast.dismiss(id);
  },

  /** Promise-based toast: shows loading → success/error */
  promise<T>(
    promise: Promise<T>,
    messages: { loading: string; success: string; error: string },
  ) {
    return sonnerToast.promise(promise, messages);
  },
};

// Re-export the type for custom usage
export type { ToastType, ToastOptions };
