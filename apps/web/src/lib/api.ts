import { useCallback, useEffect, useRef, useState } from "react";

let accessToken = "";

export function setAccessToken(token: string) {
  accessToken = token;
}

function getErrorMessage(data: unknown, status: number): string {
  if (typeof data === "object" && data !== null && "message" in data) {
    const message = (data as { message?: unknown }).message;
    if (typeof message === "string") return message;
    if (
      Array.isArray(message) &&
      message.every((item) => typeof item === "string")
    ) {
      return message.join(", ");
    }
  }
  return `Request failed (${status})`;
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const base = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(
    /\/$/,
    "",
  );
  const response = await fetch(base + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
      ...options.headers,
    },
  });

  const body = await response.text();
  let data: unknown;
  if (body) {
    try {
      data = JSON.parse(body);
    } catch {
      if (response.ok)
        throw new Error(`Server returned invalid JSON (${response.status})`);
    }
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      !path.startsWith("/auth/login") &&
      !path.startsWith("/auth/register")
    ) {
      window.dispatchEvent(new Event("auth-expired"));
    }
    throw new Error(getErrorMessage(data, response.status));
  }

  if (data === undefined)
    throw new Error(`Server returned an empty response (${response.status})`);
  return data as T;
}

export function useData<T>(
  path: string,
  {
    retainOnRefresh = false,
    refreshKey = 0,
  }: { retainOnRefresh?: boolean; refreshKey?: number } = {},
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const sequence = useRef(0);
  const previousPath = useRef(path);
  const refresh = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    const requestSequence = ++sequence.current;
    const changed = previousPath.current !== path;
    previousPath.current = path;
    if (!retainOnRefresh || changed) setError("");
    if (!path) {
      setData(null);
      return;
    }
    if (!retainOnRefresh || changed) setData(null);
    request<T>(path)
      .then((nextData) => {
        if (requestSequence === sequence.current) {
          setData(nextData);
          setError("");
        }
      })
      .catch((caught) => {
        if (requestSequence === sequence.current) {
          setError(caught instanceof Error ? caught.message : "Request failed");
        }
      });
    return () => {
      sequence.current++;
    };
  }, [path, tick, refreshKey, retainOnRefresh]);

  return { data, error, refresh };
}

export function post<T>(path: string, body: unknown = {}) {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export function useLocations() {
  const [data, setData] = useState<
    import("@buntu-commons/contracts").LocationDto[] | null
  >(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const rows: import("@buntu-commons/contracts").LocationDto[] = [];
        let page = 1;
        while (true) {
          const response = await request<
            import("@buntu-commons/contracts").Page<
              import("@buntu-commons/contracts").LocationDto
            >
          >("/locations?page=" + page + "&pageSize=100");
          rows.push(...response.items);
          if (!response.items.length || rows.length >= response.total) break;
          page++;
        }
        if (!cancelled) setData(rows);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Request failed");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { data, error };
}
