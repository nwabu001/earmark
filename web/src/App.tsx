import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { ToastProvider } from "./components/Toast";
import { AccountProvider } from "./lib/account";
import { WalletProvider } from "./lib/wallet";
import { Directory } from "./pages/Directory";
import { Landing } from "./pages/Landing";
import { FamilyList, SendList } from "./pages/Lists";
import { MerchantDesk } from "./pages/Merchant";
import { NewPlan } from "./pages/NewPlan";
import { NotFound } from "./pages/NotFound";
import { Operator } from "./pages/Operator";
import { Overview } from "./pages/Overview";
import { Pay } from "./pages/Pay";
import { PlanDetail } from "./pages/PlanDetail";
import { ReceiptPage } from "./pages/Receipt";

export function App() {
  return (
    <ToastProvider>
      <WalletProvider>
        <AccountProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route element={<AppShell />}>
                <Route path="/app" element={<Overview />} />
                <Route path="/app/send" element={<SendList />} />
                <Route path="/app/family" element={<FamilyList />} />
                <Route path="/app/plans/new" element={<NewPlan />} />
                <Route path="/app/plans/:id" element={<PlanDetail />} />
                <Route path="/app/merchant" element={<MerchantDesk />} />
                <Route path="/app/operator" element={<Operator />} />
                <Route path="/pay" element={<Pay />} />
                <Route path="/directory" element={<Directory />} />
                <Route path="/receipt/:planId/:seq" element={<ReceiptPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AccountProvider>
      </WalletProvider>
    </ToastProvider>
  );
}
