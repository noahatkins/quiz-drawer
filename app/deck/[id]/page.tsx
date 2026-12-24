import {redirect} from "next/navigation";

// Links from before sets became projects. The ids carried over.
export default async function DeckPage({params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  redirect(`/project/${encodeURIComponent(id)}/study`);
}
