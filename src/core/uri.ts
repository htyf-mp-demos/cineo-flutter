/** Encode raw Unicode and spaces without altering existing escapes or signed query delimiters. */
export function encodeUriText(value:string):string {
 return value.replace(/[^\u0021-\u007e]/gu,char=>{try{return encodeURIComponent(char);}catch{return '%EF%BF%BD';}});
}
function encodeResolved(value:string):string {
 const parts=/^([a-z][a-z\d+.-]*:\/\/[^/?#]*)(.*)$/i.exec(value);
 return parts?parts[1]+encodeUriText(parts[2]):value;
}
// RN 0.88 的 URL(base) 实现会把根路径拼在 API 路径后面，不能用于 MacCMS
// 的相对海报/播放地址；按 URI 引用规则处理，避免依赖宿主 URL polyfill。
export function resolveUri(base: string, value: string): string {
  if (!value || /^[a-z][a-z\d+.-]*:/i.test(value)) return value;
  const match = /^([a-z][a-z\d+.-]*:)\/\/([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(base);
  if (!match) return value;
  const [, scheme, authority, rawPath, query = ''] = match;
  if (value.startsWith('//')) return encodeResolved(scheme + value);
  if (value.startsWith('#')) return encodeResolved(`${scheme}//${authority}${rawPath || '/'}${query}${value}`);
  if (value.startsWith('?')) return encodeResolved(`${scheme}//${authority}${rawPath || '/'}${value}`);
  const split = value.search(/[?#]/), path = split < 0 ? value : value.slice(0, split), suffix = split < 0 ? '' : value.slice(split);
  const joined = path.startsWith('/') ? path : `${(rawPath || '/').replace(/[^/]*$/, '')}${path}`;
  // 空段对应真实的连续斜杠，不能折叠；仅移除 . 和 .. 段。
  const parts = joined.split('/'), segments = [''];
  for (let i = 1; i < parts.length; i++) {
    const segment = parts[i], last = i === parts.length - 1;
    if (segment === '.') { if (last) segments.push(''); continue; }
    if (segment === '..') { if (segments.length > 1) segments.pop(); if (last) segments.push(''); continue; }
    segments.push(segment);
  }
  const normalized = segments.join('/');
  return encodeResolved(`${scheme}//${authority}${normalized}${suffix}`);
}
