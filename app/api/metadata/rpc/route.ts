export async function POST(req: Request) {
  const rpcUrl = process.env.NEXT_PUBLIC_HELIUS_RPC_URL;
  if (!rpcUrl) {
    return Response.json(
      { error: "NEXT_PUBLIC_HELIUS_RPC_URL is missing on server" },
      { status: 500 }
    );
  }

  const body = await req.text();
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });

  const text = await res.text();
  return new Response(text, {
    status: res.status,
    headers: { "Content-Type": "application/json" },
  });
}
