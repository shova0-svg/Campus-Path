import { Outlet, createFileRoute } from "@tanstack/react-router";

/** Layout for the Account Center settings screens. */
export const Route = createFileRoute("/settings")({
  component: () => <Outlet />,
});
