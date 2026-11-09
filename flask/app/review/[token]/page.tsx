import { SharedReview } from "@/components/editor/SharedReview";
import { api } from "@/lib/editor/api.mjs";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const response = await api(
    new Request("http://localhost/api/editor/shares/" + token),
  );
  return <SharedReview token={token} initial={await response.json()} />;
}
