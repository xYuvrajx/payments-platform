// goes through our server so the browser never sees the API key
export async function POST(request: Request) {
  try {
    const { question } = await request.json();
    const response = await fetch(`${process.env.DOCS_ASSISTANT_URL}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": process.env.DOCS_ASSISTANT_API_KEY! },
      body: JSON.stringify({ project: "payments", question }),
    });
    return Response.json(await response.json(), { status: response.status });
  } catch {
    return Response.json({ detail: "The assistant isn't available right now." }, { status: 503 });
  }
}
