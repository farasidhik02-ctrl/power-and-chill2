const API = "https://app.pagescms.org/api/v1";
const REPO = "farasidhik02-ctrl/power-and-chill2";
const BRANCH = "main";

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

export function authorized(request, env) {
  const expected = String(env.IMPORTER_PASSWORD || "").trim();
  const supplied = String(request.headers.get("x-importer-password") || "").trim();
  return Boolean(expected && supplied && supplied === expected);
}

export async function cmsRequest(env, path, options = {}) {
  if (!env.PAGESCMS_TOKEN) throw new Error("The Pages CMS connection has not been configured yet.");
  const response = await fetch(API + path, {
    ...options,
    headers: {
      "Authorization": "Bearer " + env.PAGESCMS_TOKEN,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || data?.message || ("Pages CMS returned " + response.status);
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function repositoryId(env) {
  const data = await cmsRequest(env, "/repositories?query=" + encodeURIComponent(REPO));
  const items = data.items || data.repositories || [];
  const exact = items.find(item => item.fullName === REPO || item.full_name === REPO ||
    ((item.owner?.login || item.owner) + "/" + (item.name || "")) === REPO);
  const repo = exact || items[0];
  if (!repo?.id) throw new Error("Power & Chill was not found in your Pages CMS account. Check that the repository is connected there.");
  return String(repo.id);
}

export function parseTagName(item) {
  if (typeof item === "string") return item;
  if (item?.content?.name) return item.content.name;
  if (item?.fields?.name) return item.fields.name;
  if (item?.name && !String(item.name).includes("/")) return item.name;
  const source = item?.source || item?.raw || "";
  const match = String(source).match(/^name:\s*(?:"([^"]+)"|'([^']+)'|(.+))\s*$/m);
  if (match) return (match[1] || match[2] || match[3] || "").trim();
  const path = item?.path || item?.filename || "";
  const file = String(path).split("/").pop().replace(/\.ya?ml$/i, "");
  return file ? file.replace(/-/g, " ") : "";
}
