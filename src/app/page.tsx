import Link from "next/link";
import { prisma } from "@/lib/db";
import { ScanForm } from "@/components/ScanForm";
import { ScanList } from "@/components/ScanList";

export default async function Home() {
  const scans = await prisma.scan.findMany({
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <header className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            LeadForge MVP
          </p>
          <h1 className="text-3xl font-semibold">Lead search</h1>
          <p className="text-sm text-zinc-600">
            Find and rank local businesses using OpenStreetMap.
          </p>
        </header>

        <ScanForm />

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent scans</h2>
            <Link className="text-sm text-zinc-600" href="/prospects">
              View prospects
            </Link>
          </div>
          <ScanList scans={scans} />
        </section>
      </main>
    </div>
  );
}
