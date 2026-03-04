import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const prospectSchema = z.object({
  businessId: z.string().min(1),
  status: z.enum(["new", "contacted", "follow_up", "won", "lost"]).optional(),
  notes: z.string().optional(),
});

export async function GET() {
  const prospects = await prisma.prospect.findMany({
    include: { business: true },
    orderBy: { updatedAt: "desc" },
  });
  return NextResponse.json({ prospects });
}

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = prospectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const prospect = await prisma.prospect.upsert({
    where: { businessId: data.businessId },
    update: {
      status: data.status ?? "new",
      notes: data.notes ?? null,
    },
    create: {
      businessId: data.businessId,
      status: data.status ?? "new",
      notes: data.notes ?? null,
    },
  });

  return NextResponse.json({ prospect });
}
