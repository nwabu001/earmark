import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { Button, EmptyState } from "../components/ui";

export function NotFound() {
  return (
    <EmptyState
      icon={<Compass className="h-6 w-6" />}
      title="Page not found"
      body="The page you're looking for doesn't exist."
      action={
        <Link to="/">
          <Button variant="secondary">Go home</Button>
        </Link>
      }
    />
  );
}
