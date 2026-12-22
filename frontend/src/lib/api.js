// Small wrapper around fetch that talks to our FastAPI backend.
// Every error from the API has the shape {error: {code, message, details?}};
// we turn it into an ApiError so pages can show `message` and branch on `code`.

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export async function api(path, { method = 'GET', body, token, signal } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError(
      0,
      'network_error',
      "Can't reach the server. Check your connection and try again.",
    )
  }

  if (response.status === 204) return null

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data?.error
    throw new ApiError(
      response.status,
      error?.code ?? 'error',
      error?.message ?? `Request failed (${response.status}).`,
      error?.details ?? [],
    )
  }
  return data
}

// Board covers are small, so ask for a smaller picture. Commons URLs end in
// ?width=960; AIC URLs contain /full/843,/. Both offer the smaller size used here.
export function smallImage(url) {
  return url.replace(/\?width=\d+$/, '?width=500').replace(/\/full\/\d+,\//, '/full/400,/')
}
