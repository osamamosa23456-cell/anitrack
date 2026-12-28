import { StaffView } from "@/components/info-pages";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <StaffView id={Number((await params).id)} />;
}
