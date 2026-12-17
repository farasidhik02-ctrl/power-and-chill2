import { authorized, cmsRequest, json, parseTagName, repositoryId } from "../../_lib/common.js";

export async function onRequestGet({ request, env }) {
  if (!authorized(request, env)) return json({ error: "Enter the importer password to continue." }, 401);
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
