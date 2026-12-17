import { sign, verify } from 'hono/jwt'
import { decodePicture, pictureType } from '#/lib/profile'
import type { RequestServices } from '#/server/context'
import { first } from '#/server/db/sql'

const avatarPath = /^\/api\/avatars\/([a-f0-9]{32})$/

// Never copy an uploaded picture into activity snapshots or workflow payloads.
export function externalPicture(image?: string | null) {
  return image && /^https?:\/\//i.test(image) ? image : null
}

function viewerKey(services: RequestServices, viewer: string) {
  return JSON.stringify([
    'pagescms:avatar:v1',
    services.configuration.auth.secret,
    viewer,
  ])
}

// Issue grants only after the caller has authorized this particular list or
// activity item. A shared URL cannot be reused by another signed-in account.
export async function sharedPicture(
  services: RequestServices,
  viewer: string,
  image?: string | null,
) {
  const version = image && avatarPath.exec(image)?.[1]
  if (!version) return image
  // Reuse the URL within each minute without extending the five-minute grant.
  const exp = Math.floor(Date.now() / 60_000) * 60 + 300
  const grant = await sign(
    { version, exp },
    viewerKey(services, viewer),
    'HS256',
  )
  return image + '?grant=' + grant
}

export async function readAvatar(
  services: RequestServices,
  viewer: string,
  version: string,
  grant?: string,
) {
  if (!/^[a-f0-9]{32}$/.test(version)) return
  if (grant) {
    if (grant.length > 512) return
    const payload = await verify(
      grant,
      viewerKey(services, viewer),
      'HS256',
    ).catch(() => null)
    if (payload?.version !== version || !payload.exp) return
  }
  const row = await first<{
    data: ArrayBuffer | number[] | null
    legacy_image: string | null
  }>(
    services.database,
    `SELECT data, legacy_image FROM user_avatar WHERE version = ?${grant ? '' : ' AND user_id = ?'}`,
    grant ? [version] : [version, viewer],
  )
  if (!row) return
  let bytes
  if (row.data) bytes = new Uint8Array(row.data)
  else if (
    row.legacy_image &&
    /^data:image\/(?:png|jpeg|webp);base64,/i.test(row.legacy_image)
  ) {
    try {
      bytes = decodePicture(row.legacy_image)
    } catch {
      return
    }
  }
  if (!bytes) return
  const type = pictureType(bytes)
  if (type) return { bytes, type }
}
