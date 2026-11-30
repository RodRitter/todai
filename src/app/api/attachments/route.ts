import { artifactFailure, artifactForm, withArtifactStore } from "../../../server/artifact-http.ts";
import { ArtifactError } from "../../../server/artifact-store.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    return Response.json(withArtifactStore(request, (store) => {
      const file = store.read(id);
      if (!file.attachment) throw new ArtifactError("Choose a file attachment.");
      return file;
    }));
  } catch (error) { return artifactFailure(error); }
}

export async function POST(request: Request) {
  try {
    withArtifactStore(request, () => undefined);
    const form = await artifactForm(request);
    const file = form.get("file");
    if (!(file instanceof File)) throw new ArtifactError("Choose a file to attach.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const attachment = withArtifactStore(request, (store) => store.createAttachment({
      title: file.name, type: "file", creator: "You", filename: file.name, mediaType: file.type, bytes,
    }));
    return Response.json(attachment, { status: 201 });
  } catch (error) { return artifactFailure(error); }
}
