import { NextResponse } from "next/server";
import { documentStore } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET() {
  const stats = documentStore.getStats();
  return NextResponse.json(stats);
}
