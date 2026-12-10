export const mcpSseJsonResponse = (
  data: unknown,
  corsHeaders: Record<string, string>,
  status = 200,
): Response =>
  new Response(`event: message\ndata: ${JSON.stringify(data)}\n\n`, {
    status,
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      ...corsHeaders,
    },
  })

export const clientPrefersMcpSse = (request: Request): boolean =>
  (request.headers.get('accept') ?? '').toLowerCase().includes('text/event-stream')