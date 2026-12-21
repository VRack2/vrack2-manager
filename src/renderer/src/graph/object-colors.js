/**
 * Background tints for object (publish/resolve) port rows. White text sits
 * on top; one tint per role — violet for publish, cherry for resolve.
 */
const PUBLISH_TINT = '#171223';
const RESOLVE_TINT = '#221520';

/** Background tint for a resource port row; null for non-resource ports. */
export function objectPortColor(groupKey) {
  if (groupKey === 'publish') return PUBLISH_TINT;
  if (groupKey === 'resolve') return RESOLVE_TINT;
  return null;
}