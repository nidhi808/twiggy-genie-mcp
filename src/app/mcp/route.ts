import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { verifyBearer } from "@/server/services/auth";
import { buildMcpServer } from "@/server/mcp/server";
import { logEvent } from "@/server/lib/log";
import { getEnv } from "@/server/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return new Response(
    JSON.stringify({
      error: {
        code: "UNAUTHORIZED",
        message: "Missing or invalid Bearer token.",
      },
    }),
    {
      status: 401,
      headers: {
        "content-type": "application/json",
        "www-authenticate": "Bearer",
      },
    }
  );
}

function isOriginAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser MCP clients (Claude Desktop, Cursor, CLI, @ai-sdk/mcp)
  try {
    const reqOrigin = new URL(req.url).origin;
    const appOrigin = new URL(getEnv().APP_URL).origin;
    return origin === reqOrigin || origin === appOrigin;
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  if (!isOriginAllowed(req)) {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Origin not allowed." } },
      { status: 403 }
    );
  }
  const auth = await verifyBearer(req);
  if (!auth) {
    return unauthorized();
  }

  const server = buildMcpServer(auth.userId);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(req);
    return response;
  } catch (err) {
    logEvent({
      level: "error",
      event: "mcp_request_error",
      userId: auth.userId,
      error: err instanceof Error ? err.message : String(err),
    });
    return Response.json(
      { error: { code: "INTERNAL", message: "MCP request failed." } },
      { status: 500 }
    );
  }
}

export async function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
