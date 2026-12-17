import { authorized, cmsRequest, json, repositoryId } from "../_lib/common.js";

export async function onRequestPost({ request, env }) {
  if (!authorized(request, env)) return json({ error: "Importer password is incorrect." }, 401);
  try {
    const input = await request.json();
    const { filename, source, idempotencyKey } = input || {};
    if (!filename || !/^[a-z0-9]+(?:-[a-z0-9]+)*\\.md$/.test(filename)) {
      return json({ error: "The article filename is invalid." }, 400);
    }
    if (typeof source !== "string" || !source.trim() || source.length > 5 * 1024 * 1024) {
      return json({ error: "The Markdown file is empty or larger than 5 MB." }, 400);
    }
    if (!source.startsWith("---\\n") && !source.startsWith("---\\r\\n")) {
      return json({ error: "This Markdown file needs YAML frontmatter at the top, between --- lines." }, 400);
    }
    const id = await repositoryId(env);
    const key = (typeof idempotencyKey === "string" && /^[A-Za-z0-9._:-]{8,200}$/.test(idempotencyKey))
      ? idempotencyKey
      : "import-" + crypto.randomUUID().replace(/-/g, "");
    const result = await cmsRequest(env, "/repositories/" + encodeURIComponent(id) +
      "/branches/" + encodeURIComponent("main") + "/collections/articles/entries", {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify({
          filename,
          source,
          message: "Import article from Power & Chill Markdown importer"
        })
      });
    return json({ success: true, path: result.path, commit: result.commit });
  } catch (error) {
    const status = error.status || 500;
    const hint = status === 409 ? " An article with this filename may already exist." : "";
    return json({ error: error.message + hint }, status);
  }
}
