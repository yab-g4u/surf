import { NextResponse } from "next/server";
import { defaultSearxngClient } from "@/lib/searxng/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await defaultSearxngClient.healthCheck();
  return NextResponse.json(health, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, max-age=0"
    }
  });
}
