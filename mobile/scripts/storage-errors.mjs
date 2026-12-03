// Storage can encode a missing bucket as HTTP400 with a404 JSON status.
export function isMissingBucket(status, body) {
 return status === 404 || (status === 400 && (
  body?.code === 'NoSuchBucket' ||
  (String(body?.statusCode) === '404' && body?.message === 'Bucket not found')
 ));
}
