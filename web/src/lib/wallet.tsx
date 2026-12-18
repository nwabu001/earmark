import { StellarWalletsKit, KitEventType, Networks, type SwkAppTheme } from "@creit.tech/stellar-wallets-kit";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { config } from "../config";
import type { SignTransaction } from "./chain";

const theme: SwkAppTheme = {
  background: "#ffffff",
  "background-secondary": "#f7f5f0",
  "foreground-strong": "#0b1215",
  foreground: "#0b1215",
  "foreground-secondary": "#3c474b",
  primary: "#0e5e4e",
  "primary-foreground": "#ffffff",
  transparent: "rgba(0, 0, 0, 0)",
  lighter: "#ffffff",
  light: "#f7f5f0",
  "light-gray": "#d6d0c4",
  gray: "#6b7478",
  danger: "#c2412d",
  border: "#e7e3da",
  shadow: "0 18px 40px -12px rgba(11, 18, 21, 0.18)",
  "border-radius": "1rem",
  "font-family": "Inter, system-ui, sans-serif",
};

const REMEMBER_KEY = "earmark.wallet.connected";
let initialised = false;

function initKit() {
  if (initialised) return;
  StellarWalletsKit.init({
    modules: defaultModules(),
    network: config.passphrase as Networks,
    theme,
    authModal: { showInstallLabel: true, hideUnsupportedWallets: false },
  });
  initialised = true;
}

interface WalletContextValue {
  address: string | null;
  connecting: boolean;
  connect: () => Promise<string | null>;
  disconnect: () => Promise<void>;
  sign: SignTransaction;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    initKit();
    const off = StellarWalletsKit.on(KitEventType.STATE_UPDATED, (e) => {
      setAddress(e.payload.address ?? null);
    });
    const offDisconnect = StellarWalletsKit.on(KitEventType.DISCONNECT, () => {
      setAddress(null);
      localStorage.removeItem(REMEMBER_KEY);
    });
    if (localStorage.getItem(REMEMBER_KEY)) {
      StellarWalletsKit.getAddress()
        .then(({ address }) => setAddress(address))
        .catch(() => localStorage.removeItem(REMEMBER_KEY));
    }
    return () => {
      off();
      offDisconnect();
    };
  }, []);

  const connect = useCallback(async () => {
    initKit();
    setConnecting(true);
    try {
      const { address } = await StellarWalletsKit.authModal();
      setAddress(address);
      localStorage.setItem(REMEMBER_KEY, "1");
      return address;
    } catch {
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    try {
      await StellarWalletsKit.disconnect();
    } finally {
      setAddress(null);
      localStorage.removeItem(REMEMBER_KEY);
    }
  }, []);

  const sign = useCallback<SignTransaction>(
    (xdr, opts) =>
      StellarWalletsKit.signTransaction(xdr, {
        networkPassphrase: opts?.networkPassphrase ?? config.passphrase,
        address: opts?.address ?? address ?? undefined,
      }),
    [address],
  );

  const value = useMemo(() => ({ address, connecting, connect, disconnect, sign }), [address, connecting, connect, disconnect, sign]);
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}
