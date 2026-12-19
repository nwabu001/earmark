import { FlaskConical } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { demoAvailable } from "../lib/demo";
import { friendlyError } from "../lib/errors";
import { useWallet } from "../lib/wallet";
import { useToast } from "./Toast";
import { Button } from "./ui";

/** Starts the two-wallet testnet demo. Hidden on any other network. */
export function DemoButton({ to, size = "lg" }: { to?: string; size?: "sm" | "md" | "lg" }) {
  const { startDemo, demoStep, demo } = useWallet();
  const toast = useToast();
  const navigate = useNavigate();
  if (!demoAvailable) return null;
  return (
    <Button
      size={size}
      variant="secondary"
      loading={demoStep !== null}
      icon={<FlaskConical className="h-4 w-4" />}
      onClick={async () => {
        try {
          if (!demo) await startDemo();
          if (to) navigate(to);
        } catch (e) {
          console.error(e);
          toast.error("The demo didn't start", friendlyError(e, "faucet"));
        }
      }}
    >
      {demoStep ?? (demo ? "Open the demo" : "Try the demo, no wallet needed")}
    </Button>
  );
}
