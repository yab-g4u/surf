import { NextResponse } from "next/server";
import { generateSurfDigest } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET() {
  const digest = generateSurfDigest();
  return NextResponse.json(digest);
}
