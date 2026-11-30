import type { ArtifactStore } from "../../../../server/artifact-store.ts";
import { artifactFailure, openArtifactStore } from "../../../../server/artifact-http.ts";
import { contentSlice, readArtifactContent } from "../../../../server/artifact-content.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  let store: ArtifactStore | undefined;
  try {
    store = openArtifactStore(request);
    const params = new URL(request.url).searchParams;
    const content = await readArtifactContent(store, params.get("id") ?? "", request.signal);
    return Response.json(contentSlice(content));
  } catch (error) { return artifactFailure(error); }
  finally { store?.close(); }
}
