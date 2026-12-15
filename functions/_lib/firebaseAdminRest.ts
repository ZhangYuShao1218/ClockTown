interface ServiceAccountJson {
  client_email: string;
  private_key: string;
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const base64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getFirebaseAccessToken(sa: ServiceAccountJson): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      sub: sa.client_email,
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
      scope:
        "https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/firebase.database",
    })
  );

  const signingInput = `${header}.${payload}`;
  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`無法取得 Firebase Access Token: ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token: string };
  return tokenData.access_token;
}

export interface FirebaseRestConfig {
  databaseUrl: string;
  serviceAccountJson: string;
  dbEnv?: string;
}

function normalizeDbPath(config: FirebaseRestConfig, relativePath: string): string {
  const base = config.databaseUrl.replace(/\/+$/, "");
  const env = (config.dbEnv || "prod").trim() || "prod";
  const cleanRel = relativePath.replace(/^\/+/, "");
  return `${base}/envs/${env}/${cleanRel}.json`;
}

export async function rtdbGet<T>(config: FirebaseRestConfig, relativePath: string): Promise<T | null> {
  const sa = JSON.parse(config.serviceAccountJson) as ServiceAccountJson;
  const token = await getFirebaseAccessToken(sa);
  const res = await fetch(normalizeDbPath(config, relativePath), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Firebase RTDB 讀取失敗 (${res.status})`);
  }
  return (await res.json()) as T | null;
}

export async function rtdbPatch(
  config: FirebaseRestConfig,
  relativePath: string,
  data: Record<string, unknown>
): Promise<void> {
  const sa = JSON.parse(config.serviceAccountJson) as ServiceAccountJson;
  const token = await getFirebaseAccessToken(sa);
  const res = await fetch(normalizeDbPath(config, relativePath), {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firebase RTDB 寫入失敗 (${res.status}): ${errText}`);
  }
}
