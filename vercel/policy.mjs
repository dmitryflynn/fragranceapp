import {borrowedImages} from '../library/settings.mjs'
// The app uses inline handlers, so inline script stays allowed. The policy
// still blocks outside scripts, and sending data anywhere but this site.
export const appPolicy=[
 "default-src 'self'","script-src 'self' 'unsafe-inline'","style-src 'self' 'unsafe-inline'",
 "img-src 'self' data: blob:"+(borrowedImages?" https://fimgs.net https://www.perfumenz.co.nz":""),"font-src 'self'","connect-src 'self'",
 "worker-src 'self'","manifest-src 'self'","object-src 'none'","base-uri 'none'","form-action 'self'","frame-src 'none'","frame-ancestors 'none'"
].join('; ')
