import Link from "next/link";
import { prisma } from "@/lib/db";
import { cleanBusinessName } from "@/lib/outreach/generateOutreachMessage";

export default async function ProspectsPage() {
  const prospects = await prisma.prospect.findMany({
    include: { business: true },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <header className="space-y-2">
          <Link className="text-sm text-zinc-600" href="/">
            ← Back to search
          </Link>
          <h1 className="text-2xl font-semibold">Prospects</h1>
          <p className="text-sm text-zinc-600">
            Saved businesses with follow-up status.
          </p>
        </header>

        <section className="rounded border bg-white">
          <div className="grid grid-cols-5 gap-3 border-b px-4 py-3 text-xs font-semibold uppercase text-zinc-500">
            <div className="col-span-2">Business</div>
            <div>Status</div>
            <div>Notes</div>
            <div>Updated</div>
          </div>
          {prospects.map((prospect) => (
            <div
              key={prospect.id}
              className="grid grid-cols-5 gap-3 border-b px-4 py-3 text-sm last:border-b-0"
            >
              <div className="col-span-2">
                <p className="font-medium">
                  {prospect.business.name ? cleanBusinessName(prospect.business.name) : "Unnamed business"}
                </p>
                <p className="text-xs text-zinc-500">
                  {prospect.business.category ?? "Uncategorized"}
                </p>
              </div>
              <div className="text-xs text-zinc-600">{prospect.status}</div>
              <div className="text-xs text-zinc-600">
                {prospect.notes ?? "—"}
              </div>
              <div className="text-xs text-zinc-600">
                {prospect.updatedAt.toLocaleDateString()}
              </div>
            </div>
          ))}
          {prospects.length === 0 ? (
            <div className="px-4 py-6 text-sm text-zinc-500">
              No saved prospects yet.
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
