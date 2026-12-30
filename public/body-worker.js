// Runs the camera tracker of public/body.js away from the page, so the page never waits for it.
// A classic worker, because the tracker's library loads itself with importScripts.
import('/body.js').then(b=>b.serve(self),()=>self.postMessage({error:'worker'}))
