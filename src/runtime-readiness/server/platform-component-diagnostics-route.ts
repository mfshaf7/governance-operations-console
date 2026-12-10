import { NextResponse } from "next/server";

import { isComponentDiagnosticsId } from "../model/system-component-diagnostics";
import { readSystemComponentEvents, readSystemComponents } from "./platform-component-diagnostics";

const headers = {
  "Cache-Control": "no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

function rejectUnscoped(request: Request) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== url.origin)) {
    return NextResponse.json({ error: "Use the Console diagnostics panel." }, { headers, status: 403 });
  }
  if (url.search) return NextResponse.json({ error: "Unsupported diagnostics filter." }, { headers, status: 400 });
}

export async function componentHealthGET(request: Request) {
  return rejectUnscoped(request) ?? NextResponse.json(await readSystemComponents(), { headers });
}

export async function componentEventsGET(request: Request, context: { params: Promise<{ component: string }> }) {
  const rejected = rejectUnscoped(request);
  if (rejected) return rejected;
  const { component } = await context.params;
  if (!isComponentDiagnosticsId(component)) return NextResponse.json({ error: "Unknown component." }, { headers, status: 404 });
  return NextResponse.json(await readSystemComponentEvents(component), { headers });
}
