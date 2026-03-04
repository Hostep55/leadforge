import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ScanResults } from "@/components/ScanResults";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ScanDetailPage({ params }: PageProps) {
  const { id } = await params;
  const scan = await prisma.scan.findUnique({
    where: { id },
  });

  if (!scan) {
    notFound();
  }

  return <ScanResults scanId={id} />;
}
