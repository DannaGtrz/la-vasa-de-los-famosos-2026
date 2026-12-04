import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/server-auth";

export default async function ProduccionAliasPage() {
  await requireAdminSession();
  redirect("/admin");
}
