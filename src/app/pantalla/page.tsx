import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/server-auth";

export default async function PantallaAliasPage() {
  await requireAdminSession();
  redirect("/admin/qr");
}
