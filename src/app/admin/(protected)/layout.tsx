import { requireAdminSession } from "@/lib/auth/server-auth";
import { isDemoMode } from "@/lib/app-mode";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdminSession();

  return (
    <AdminShell adminName={session.displayName} isDemoMode={isDemoMode()}>
      {children}
    </AdminShell>
  );
}
