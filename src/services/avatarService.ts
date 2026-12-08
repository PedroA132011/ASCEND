import { supabase } from "../lib/supabase";

const SIGNED_TTL_SECONDS = 3600;
const REFRESH_MARGIN_MS = 300_000;

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();
const inflightRequests = new Map<string, Promise<string>>();

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1];
  const ext = MIME_TO_EXT[mime];
  if (!ext) return null;

  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  if (bytes.byteLength > 2_000_000) {
    return null;
  }

  return { blob: new Blob([bytes], { type: mime }), ext };
}

export async function uploadAvatarDataUrl(userId: string, dataUrl: string): Promise<string> {
  const parsed = dataUrlToBlob(dataUrl);
  if (!parsed) {
    throw new Error("Imagem inválida ou acima do limite de 2 MB.");
  }

  const targetPath = `${userId}/avatar.${parsed.ext}`;
  const { error } = await supabase.storage.from("avatars").upload(targetPath, parsed.blob, {
    upsert: true,
    contentType: parsed.blob.type,
    cacheControl: "3600",
  });

  if (error) {
    throw new Error("Não foi possível enviar o avatar para o armazenamento seguro.");
  }

  // Remove extensões antigas se o usuário trocou de formato
  const otherExts = Object.values(MIME_TO_EXT)
    .filter((ext) => ext !== parsed.ext)
    .map((ext) => `${userId}/avatar.${ext}`);
  await supabase.storage.from("avatars").remove(otherExts);

  signedUrlCache.delete(targetPath);
  return targetPath;
}

export async function removeUserAvatar(userId: string): Promise<void> {
  const paths = Object.values(MIME_TO_EXT).map((ext) => `${userId}/avatar.${ext}`);
  await supabase.storage.from("avatars").remove(paths);
  for (const p of paths) signedUrlCache.delete(p);
}

export async function getSignedAvatarUrl(avatarPath: string): Promise<string> {
  if (!avatarPath) return "";
  if (avatarPath.startsWith("data:image/")) return avatarPath;

  const now = Date.now();
  const cached = signedUrlCache.get(avatarPath);
  if (cached && cached.expiresAt - REFRESH_MARGIN_MS > now) {
    return cached.url;
  }

  const pending = inflightRequests.get(avatarPath);
  if (pending) return pending;

  const req = (async () => {
    try {
      const { data, error } = await supabase.storage
        .from("avatars")
        .createSignedUrl(avatarPath, SIGNED_TTL_SECONDS);
      if (error || !data?.signedUrl) {
        return "";
      }
      signedUrlCache.set(avatarPath, {
        url: data.signedUrl,
        expiresAt: Date.now() + SIGNED_TTL_SECONDS * 1000,
      });
      return data.signedUrl;
    } catch {
      return "";
    } finally {
      inflightRequests.delete(avatarPath);
    }
  })();

  inflightRequests.set(avatarPath, req);
  return req;
}

export function clearAvatarCache(): void {
  signedUrlCache.clear();
  inflightRequests.clear();
}
