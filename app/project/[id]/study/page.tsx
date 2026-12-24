import {StudyView} from "@/app/components/StudyView";

export default async function StudyPage({params, searchParams}: {params: Promise<{id: string}>; searchParams: Promise<{cards?: string | string[]}>}) {
  const {id} = await params;
  return <StudyView id={id} weakOnly={(await searchParams).cards === "weak"} />;
}
