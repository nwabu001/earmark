import { Buffer } from "buffer";
import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppShell } from "./components/AppShell";
import { ToastProvider } from "./components/Toast";
import { AccountProvider } from "./lib/account";
import { WalletProvider } from "./lib/wallet";
import { Directory } from "./pages/Directory";
import { Landing } from "./pages/Landing";
import { FamilyList, SendList } from "./pages/Lists";
import { MerchantDesk } from "./pages/Merchant";
import { NewPlan } from "./pages/NewPlan";
import { Overview } from "./pages/Overview";
import { Pay } from "./pages/Pay";

(globalThis as unknown as { Buffer: typeof Buffer }).Buffer ??= Buffer;

function render(path: string) {
  return renderToString(
    <ToastProvider>
      <WalletProvider>
        <AccountProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route element={<AppShell />}>
                <Route path="/app" element={<Overview />} />
                <Route path="/app/send" element={<SendList />} />
                <Route path="/app/family" element={<FamilyList />} />
                <Route path="/app/plans/new" element={<NewPlan />} />
                <Route path="/app/merchant" element={<MerchantDesk />} />
                <Route path="/pay" element={<Pay />} />
                <Route path="/directory" element={<Directory />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AccountProvider>
      </WalletProvider>
    </ToastProvider>,
  );
}

describe("pages render without crashing", () => {
  it("landing page", () => {
    const html = render("/");
    expect(html).toContain("Money that arrives with a");
    expect(html).toContain("How it works");
  });
  it.each(["/app", "/app/send", "/app/family", "/app/plans/new", "/app/merchant", "/directory"])("%s", (path) => {
    expect(render(path)).toContain("earmark");
  });
  it("rejects a bad payment link", () => {
    expect(render("/pay?to=nope")).toContain("payment link isn&#x27;t valid");
  });
});
