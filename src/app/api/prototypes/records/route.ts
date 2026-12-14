import { prototypeAttentionView } from "../../../../domain-workspaces/prototype/live-runtime/prototype-workspace-live-projection.ts";
import {readPrototypeRegister} from "../../../../domain-workspaces/prototype/server/prototype-register-query.ts";
import { NextResponse } from "next/server";
import { prototypeLandingOosConfigured, readCanonicalPrototypeWorkspace, readCanonicalPrototypeOverview } from "../../../../domain-workspaces/prototype/server/prototype-landing-oos-client.ts";

export const dynamic = "force-dynamic";

export async function GET(request:Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!prototypeLandingOosConfigured()) return NextResponse.json({ mode: "disconnected-preview", projection: null, error: null }, { headers });
  try {
    const query=new URL(request.url).searchParams;
    if (query.get("view") === "attention") {
      if (query.size !== 1) return NextResponse.json({ error: "Invalid attention request." }, { status: 400, headers });
      return NextResponse.json({ mode: "live", projection: prototypeAttentionView(await readCanonicalPrototypeWorkspace()), error: null }, { headers });
    }
    if(query.get("view")==="overview")return NextResponse.json({mode:"live",projection:await readCanonicalPrototypeOverview(),error:null},{headers});
    if(query.get("view")==="register")return NextResponse.json(await readPrototypeRegister(query,undefined,request.signal),{headers});
    return NextResponse.json({ mode: "live", projection: await readCanonicalPrototypeWorkspace(), error: null }, { headers }); }
  catch { return NextResponse.json({ mode: "live", projection: null, error: "Canonical Prototype records are unavailable. Fixtures are not a fallback." }, { headers, status: 503 }); }
}
