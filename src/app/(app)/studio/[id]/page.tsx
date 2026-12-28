import { StudioView } from "@/components/info-pages";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <StudioView id={Number((await params).id)} />;
}
