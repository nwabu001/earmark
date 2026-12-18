import { createContext, useContext, type ReactNode } from "react";
import type { AccountState } from "./chain";
import { useAccount } from "./hooks";
import { useWallet } from "./wallet";

interface AccountContextValue {
  account: AccountState | null | undefined;
  loading: boolean;
  refresh: () => void;
}

const AccountContext = createContext<AccountContextValue>({ account: undefined, loading: false, refresh: () => {} });

/** Balances of the connected wallet, shared by the header and every page. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const { address } = useWallet();
  const { data, loading, reload } = useAccount(address);
  return <AccountContext.Provider value={{ account: data, loading, refresh: reload }}>{children}</AccountContext.Provider>;
}

export function useAccountState() {
  return useContext(AccountContext);
}
