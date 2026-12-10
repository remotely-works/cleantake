export async function POST(request: Request) {
  const event = await request.json().catch(() => null);
  if (event?.type === "url_verification" && typeof event.challenge === "string") {
    return Response.json({ challenge: event.challenge });
  }
  return new Response(null, { status: 200 });
}
