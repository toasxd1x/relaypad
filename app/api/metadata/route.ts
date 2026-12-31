

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/gif"];
const LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;

// In memory: resets on restart and is counted separately by each server instance.
const hits = new Map<string, { count: number; resetAt: number }>();

// Returns 0 if allowed, otherwise the seconds to wait.
function rateLimit(ip: string): number {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [key, value] of hits) if (value.resetAt <= now) hits.delete(key);
  }
  const entry = hits.get(ip);
  if (!entry || entry.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return 0;
  }
  if (entry.count >= LIMIT) return Math.ceil((entry.resetAt - now) / 1000);
  entry.count++;
  return 0;
}

// These headers are only trustworthy if your host or proxy overwrites them.
function clientIp(req: Request): string {
  return (
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown"
  );
}

async function pin(file: Blob, fileName: string, jwt: string): Promise<string> {
  const body = new FormData();
  body.append("network", "public");
  body.append("file", file, fileName);
  const res = await fetch("https://uploads.pinata.cloud/v3/files", {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body,
  });
  if (!res.ok) throw new Error(`Pinata upload failed (${res.status})`);
  const { data } = await res.json();
  if (!data?.cid) throw new Error("Pinata returned no CID");
  return `https://ipfs.io/ipfs/${data.cid}`;
}

const fail = (error: string, status: number, headers?: Record<string, string>) =>
  Response.json({ error }, { status, headers });

export async function POST(req: Request) {
  const jwt = process.env.PINATA_JWT;
  if (!jwt) return fail("Uploads are not configured", 500);

  const wait = rateLimit(clientIp(req));
  if (wait) return fail("Too many uploads. Try again later.", 429, { "Retry-After": String(wait) });

  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES + 100_000) {
    return fail("Upload is too large", 413);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Invalid form data", 400);
  }

  const text = (key: string) => String(form.get(key) ?? "").trim();
  const image = form.get("file");
  const name = text("name");
  const symbol = text("symbol");

  if (!(image instanceof File) || !ALLOWED_TYPES.includes(image.type) || image.size > MAX_IMAGE_BYTES) {
    return fail("Add a PNG, JPG or GIF under 4 MB", 400);
  }
  if (!name || name.length > 32 || !symbol || symbol.length > 10) {
    return fail("Name (max 32) and ticker (max 10) are required", 400);
  }

  try {
    const metadata = {
      name,
      symbol,
      description: text("description").slice(0, 1000),
      image: await pin(image, image.name, jwt),
      twitter: text("twitter").slice(0, 200),
      showName: true,
    };
    const json = new Blob([JSON.stringify(metadata)], { type: "application/json" });
    return Response.json({ metadataUri: await pin(json, "metadata.json", jwt) });
  } catch (error) {
    console.error(error);
    return fail("Metadata upload failed", 502);
  }
}