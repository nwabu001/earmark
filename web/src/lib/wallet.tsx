import { StellarWalletsKit, KitEventType, Networks, type SwkAppTheme } from "@creit.tech/stellar-wallets-kit";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { config } from "../config";
import type { SignTransaction } from "./chain";
import { clearDemo, demoSign, restoreDemo, setDemoRole, startDemo as createDemo, type DemoRole, type DemoWallets } from "./demo";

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
  /** The built-in testnet demo wallets, when they are in use instead of a real wallet. */
  demo: DemoWallets | null;
  /** What demo setup is doing right now, or null. */
  demoStep: string | null;
  startDemo: () => Promise<void>;
  switchDemo: (role: DemoRole) => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [kitAddress, setAddress] = useState<string | null>(null);
  const [demo, setDemo] = useState<DemoWallets | null>(restoreDemo);
  const [demoStep, setDemoStep] = useState<string | null>(null);
  const address = demo ? demo[demo.role] : kitAddress;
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

  const startDemo = useCallback(async () => {
    setDemoStep("Starting…");
    try {
      setDemo(await createDemo(setDemoStep));
    } finally {
      setDemoStep(null);
    }
  }, []);

  const switchDemo = useCallback((role: DemoRole) => setDemo(setDemoRole(role)), []);

  const disconnect = useCallback(async () => {
    if (demo) {
      clearDemo();
      setDemo(null);
      return;
    }
    try {
      await StellarWalletsKit.disconnect();
    } finally {
      setAddress(null);
      localStorage.removeItem(REMEMBER_KEY);
    }
  }, [demo]);

  const sign = useCallback<SignTransaction>(
    (xdr, opts) => {
      const signer = opts?.address ?? address ?? undefined;
      if (demo) return demoSign(xdr, { address: signer });
      return StellarWalletsKit.signTransaction(xdr, {
        networkPassphrase: opts?.networkPassphrase ?? config.passphrase,
        address: signer,
      });
    },
    [address, demo],
  );

  const value = useMemo(
    () => ({ address, connecting, connect, disconnect, sign, demo, demoStep, startDemo, switchDemo }),
    [address, connecting, connect, disconnect, sign, demo, demoStep, startDemo, switchDemo],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}
