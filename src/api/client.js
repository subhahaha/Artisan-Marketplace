// One place that knows how to talk to the API: the base URL, the login token,
// and turning failed responses into readable errors.

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";
const TOKEN_KEY = "kaarigar-token";

export const tokenStore = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage unavailable (private mode etc.) */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = "ApiError";
    this.status = status; // 0 means the server couldn't be reached at all
    this.details = details;
  }
}

// export async function request(path, { method = "GET", body, auth = false } = {}) {
//   const headers = {};
//   if (body !== undefined) headers["Content-Type"] = "application/json";
//   if (auth) {
//     const token = tokenStore.get();
//     if (token) headers.Authorization = `Bearer ${token}`;
//   }

//   let res;
//   try {
//     res = await fetch(`${BASE_URL}${path}`, {
//       method,
//       headers,
//       body: body !== undefined ? JSON.stringify(body) : undefined,
//     });
//   } catch {
//     throw new ApiError(
//       "Couldn't reach the server. Check your connection and try again.",
//       0
//     );
//   }

//   if (res.status === 204) return null;

//   let data = null;
//   try {
//     data = await res.json();
//   } catch {
//     /* response had no JSON body */
//   }

//   if (!res.ok) {
//     // The saved login was rejected (expired, or the account is gone).
//     // Forget it and tell the rest of the app to log the user out.
//     if (res.status === 401 && auth) {
//       tokenStore.clear();
//       window.dispatchEvent(new Event("auth:expired"));
//     }
//     throw new ApiError(
//       data?.error || `Request failed (${res.status})`,
//       res.status,
//       data?.details
//     );
//   }

//   return data;
// }


export async function request(path, { method = "GET", body, auth = false } = {}) {
  const headers = {};

  const isFormData = body instanceof FormData;

  if (body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body:
        body !== undefined
          ? isFormData
            ? body
            : JSON.stringify(body)
          : undefined,
    });
  } catch {
    throw new ApiError(
      "Couldn't reach the server. Check your connection and try again.",
      0
    );
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* response had no JSON body */
  }

  if (!res.ok) {
    if (res.status === 401 && auth) {
      tokenStore.clear();
      window.dispatchEvent(new Event("auth:expired"));
    }

    throw new ApiError(
      data?.error || `Request failed (${res.status})`,
      res.status,
      data?.details
    );
  }

  return data;
}
