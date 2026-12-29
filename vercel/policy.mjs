// The app uses inline handlers, so inline script stays allowed. The policy
// still blocks outside scripts, building code from text (WebAssembly is allowed, for
// public/body.js), and sending data anywhere but this site.
export const appPolicy=[
 "default-src 'self'","script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'","style-src 'self' 'unsafe-inline'",
 "img-src 'self' data: blob: https://fimgs.net https://www.perfumenz.co.nz","font-src 'self'","connect-src 'self'",
 "worker-src 'self'","manifest-src 'self'","object-src 'none'","base-uri 'none'","form-action 'self'","frame-src 'none'","frame-ancestors 'none'"
].join('; ')
// The camera is for scanning bottles and the scent map, on this site only.
export const permissions='camera=(self), microphone=(), payment=(), usb=(), geolocation=(self)'
// The camera tracker in body/. Its folder name holds the version, so a file never changes.
export const bodyHeaders={'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}
