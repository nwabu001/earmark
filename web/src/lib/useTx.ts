import { useCallback, useState } from "react";
import { useToast } from "../components/Toast";
import { friendlyError, type ContractName } from "./errors";

/**
 * Wraps a wallet action: tracks whether it is running, shows a toast with an
 * explorer link on success and a plain-language message on failure.
 */
export function useTx() {
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(
      key: string,
      action: () => Promise<{ result?: T; hash?: string } | void>,
      opts: { success: string; body?: string; contract?: ContractName },
    ): Promise<T | undefined | false> => {
      setPending(key);
      try {
        const out = await action();
        toast.success(opts.success, { body: opts.body, hash: out ? out.hash : undefined });
        return out ? out.result : undefined;
      } catch (e) {
        console.error(e);
        toast.error("That didn't go through", friendlyError(e, opts.contract));
        return false;
      } finally {
        setPending(null);
      }
    },
    [toast],
  );

  return { run, pending };
}
