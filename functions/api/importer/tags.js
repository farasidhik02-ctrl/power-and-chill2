import { authorized, cmsRequest, json, parseTagName, repositoryId } from "../../_lib/common.js";

export async function onRequestGet({ request, env }) {
  const expected = String(env.IMPORTER_PASSWORD || "").trim();
  const supplied = String(request.headers.get("x-importer-password") || "").trim();
  if (!expected) return json({ error: "Server configuration issue: Cloudflare is not passing the IMPORTER_PASSWORD secret to this function." }, 500);
  if (!supplied) return json({ error: "No password was received by the server. Please enter it again." }, 401);
  if (supplied !== expected) return json({ error: "The server received a password, but it does not match the configured IMPORTER_PASSWORD secret." }, 401);
  try {
    const id = await repositoryId(env);
    const data = await cmsRequest(env, "/repositories/" + encodeURIComponent(id) +
      "/branches/" + encodeURIComponent("main") + "/collections/tags/entries?limit=200");
    const names = [...new Set((data.items || []).map(parseTagName).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    return json({ tags: names });
  } catch (error) {
    return json({ error: error.message }, error.status || 500);
  }
}
