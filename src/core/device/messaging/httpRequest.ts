interface HttpRequestHost {
  request(data: unknown, opts?: Record<string, unknown>): Promise<unknown>
}

export function httpRequest(
  this: HttpRequestHost,
  data: Record<string, unknown>,
  opts: Record<string, unknown> = {},
): Promise<unknown> {
  return this.request(
    {
      method: 'http.request',
      params: data,
    },
    opts,
  )
}
