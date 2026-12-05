import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PastCase } from "@/components/protocols/PastCase";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";
import { getCase } from "@/lib/cases/repo";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PastCasePage({ params }: PageProps<"/cases/[id]">) {
  const { id } = await params;
  const session = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  const detail = session && UUID.test(id) ? await getCase(session.userId, id) : null;
  if (!detail) notFound();
  return <PastCase detail={detail} />;
}
