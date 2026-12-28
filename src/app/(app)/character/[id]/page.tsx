import { CharacterView } from "@/components/info-pages";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <CharacterView id={Number((await params).id)} />;
}
