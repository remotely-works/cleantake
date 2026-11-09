import { SharedReview } from "@/components/product/shared-review";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <SharedReview id={(await params).id} />;
}
