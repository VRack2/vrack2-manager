// Какие секции бандла улик непустые — порядок табов AiVerify-модалок.
export function bundleTabIds(bundle) {
  const ids = [];
  if (bundle && Object.keys(bundle.metrics || {}).length) ids.push('metrics');
  if (bundle && Array.isArray(bundle.devices) && bundle.devices.length) ids.push('devices');
  if (bundle && Array.isArray(bundle.logs) && bundle.logs.length) ids.push('logs');
  return ids;
}
