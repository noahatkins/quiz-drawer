import Link from "next/link";

export function NotFound() {
  return (
    <div className="m-auto text-center">
      <h1 className="title-md">Project not found</h1>
      <p className="mt-3 text-muted">It may have been deleted, or it’s saved in a different folder or browser.</p>
      <Link href="/" className="label btn mt-8">
        All projects
      </Link>
    </div>
  );
}
