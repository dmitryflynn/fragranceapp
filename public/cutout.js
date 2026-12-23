// photos.js also defines the shared pixel routine exercised by the image tests.
importScripts('photos.js')
self.onmessage=({data:bitmap})=>{
 try{
  const {width,height}=bitmap
  const canvas=new OffscreenCanvas(width,height)
  const context=canvas.getContext('2d',{willReadFrequently:true})
  context.drawImage(bitmap,0,0)
  const image=context.getImageData(0,0,width,height)
  if(!clearBackdrop(image.data,width,height))return postMessage(null)
  context.putImageData(image,0,0)
  const result=canvas.transferToImageBitmap()
  postMessage(result,[result])
 }catch{postMessage(null)}
 finally{bitmap.close()}
}
