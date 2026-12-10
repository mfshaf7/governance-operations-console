import { NextResponse } from "next/server";

import { readSystemStatus, unavailableSystemStatus } from "./platform-system-status-adapter";

const headers = {
  "Cache-Control": "no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== url.origin)) {
    return NextResponse.json(unavailableSystemStatus(), { headers, status: 403 });
  }
  if (url.search) return NextResponse.json(unavailableSystemStatus(), { headers, status: 400 });

  try {
    return NextResponse.json(await readSystemStatus(), { headers });
  } catch {
    return NextResponse.json(unavailableSystemStatus(), { headers });
  }
}
