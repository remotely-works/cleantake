export function jsonResponse(data, status = 200) {
  return Response.json(data, { status });
}

export function errorResponse(error) {
  const status = Number(error?.status) || 500;
  return Response.json({ error: error?.message || "Internal server error" }, { status });
}
