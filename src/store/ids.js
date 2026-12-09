// Ids are random UUIDv4 strings, never auto-increment keys, so records can
// move between stores and machines (PLAN §3.3).
export function newId() {
  return crypto.randomUUID();
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isId(value) {
  return typeof value === 'string' && UUID_V4.test(value);
}
