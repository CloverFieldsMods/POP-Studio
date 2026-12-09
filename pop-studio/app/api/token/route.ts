import { NextResponse } from "next/server";
import { developerToken } from "@/lib/appleToken";

export async function GET() {
  try { return NextResponse.json({ token: await developerToken() }); }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
