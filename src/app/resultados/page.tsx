import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/server-auth";
import { getCurrentPollRow } from "@/lib/db/repositories";

export default async function ResultadosAliasPage() {
  await requireAdminSession();
  const current = await getCurrentPollRow();
  if (current) {
    redirect(`/admin/resultados/${current.id}`);
  }
  redirect("/admin");
}
