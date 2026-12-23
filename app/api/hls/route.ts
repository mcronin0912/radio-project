import { NextRequest } from "next/server";
import { fetchHls, isHttpUrl } from "@/lib/hls-proxy";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url || !isHttpUrl(url)) {
    return new Response("Missing url param", { status: 400 });
  }

  try {
    const result = await fetchHls(url);
    return new Response(result.body, {
      status: result.status,
      headers: {
        "Content-Type": result.contentType,
        "Cache-Control": "no-cache",
      },
    });
  } catch {
    return new Response("Failed to fetch stream", { status: 502 });
  }
}
