import {chromium} from '@playwright/test';
import path from 'node:path';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:430,height:932},deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8087/fragrance/fabulous');
 await page.getByRole('button',{name:'Explore in 3D',exact:true}).click();
 await page.getByRole('button',{name:'Reset view',exact:true}).waitFor();
 await page.screenshot({path:path.resolve('../scent-library-v2-bottle.png')});
 await page.getByRole('button',{name:'Remove cap',exact:true}).click();
 const spray=page.getByRole('button',{name:'Spray',exact:true});
 await page.waitForFunction(()=>[...document.querySelectorAll('[role="button"]')].some(b=>b.getAttribute('aria-label')==='Spray'&&b.getAttribute('aria-disabled')!=='true'));
 const box=await page.locator('iframe').boundingBox();
 await page.mouse.move(box.x+box.width*.5,box.y+box.height*.55);await page.mouse.down();await page.mouse.move(box.x+box.width*.5+40,box.y+box.height*.55,{steps:10});await page.mouse.up();
 await spray.click();await page.waitForTimeout(115);
 await page.screenshot({path:path.resolve('../scent-library-v2-spray.png')});
 await page.goto('http://127.0.0.1:8087/');
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).waitFor();
 await page.screenshot({path:path.resolve('../scent-library-v2-home.png')});
 console.log(JSON.stringify({pageErrors:errors}));
}finally{await browser.close();}
