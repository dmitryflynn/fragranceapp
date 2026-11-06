import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/');});
test('multiple bottle formats survive reload and offline navigation',async({page,context})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Add to collection',exact:true}).click();
 await page.getByRole('textbox',{name:'Size (mL)',exact:true}).fill('100');
 await page.getByRole('button',{name:'Add bottle',exact:true}).click();
 await expect(page.getByText('1 active item in your collection',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Add to collection',exact:true}).click();
 await page.getByRole('button',{name:'sample',exact:true}).click();
 await page.getByRole('textbox',{name:'Size (mL)',exact:true}).fill('2');
 await page.getByRole('button',{name:'Add bottle',exact:true}).click();
 await expect(page.getByText('2 active items in your collection',{exact:true})).toBeVisible();
 await page.reload();await expect(page.getByText('2 active items in your collection',{exact:true})).toBeVisible();
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);
 await page.getByRole('link',{name:'Collection',exact:true}).click();
 await expect(page.getByText('100 mL · bottle',{exact:true})).toBeVisible();
 await expect(page.getByText('2 mL · sample',{exact:true})).toBeVisible();
 await context.setOffline(false);
});
test('private missing fragrance can be recorded and found',async({page})=>{
 await page.getByRole('button',{name:'Add a private fragrance',exact:true}).click();
 await page.getByRole('textbox',{name:'Fragrance name',exact:true}).fill('Rain on the terrace');
 await page.getByRole('textbox',{name:'House / brand',exact:true}).fill('Private Atelier');
 await page.getByRole('textbox',{name:'Key notes (comma separated)',exact:true}).fill('Vetiver, Cedar');
 await page.getByRole('button',{name:'Save private fragrance',exact:true}).click();
 await page.getByRole('textbox',{name:'Search fragrances, houses or notes',exact:true}).fill('Rain on the terrace');
 await expect(page.getByRole('link',{name:'View Rain on the terrace, Eau de parfum',exact:true})).toBeVisible();
 await page.reload();await page.getByRole('textbox',{name:'Search fragrances, houses or notes',exact:true}).fill('Rain on the terrace');
 await page.getByRole('link',{name:'View Rain on the terrace, Eau de parfum',exact:true}).click();
 await expect(page.getByText('Your private entry.',{exact:false})).toBeVisible();
});
test('sampling workflow stores private impressions and decision',async({page})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Plan to sample',exact:true}).click();
 await page.getByRole('link',{name:'Collection',exact:true}).click();
 await page.getByRole('button',{name:'Sampling',exact:true}).click();
 await page.getByRole('button',{name:'Record a sample test',exact:true}).click();
 await page.getByRole('textbox',{name:'Opening, drydown and your overall impression',exact:true}).fill('Almond first, then a softer leather.');
 await page.getByRole('button',{name:'Not for me',exact:true}).click();
 await page.getByRole('button',{name:'Save sample test',exact:true}).click();
 await page.getByRole('button',{name:'Tested',exact:true}).click();
 await expect(page.getByText('Almond first, then a softer leather.',{exact:true})).toBeVisible();
 await expect(page.getByText('3/5 · Decision: pass',{exact:true})).toBeVisible();
});
test('virtual cap and spray do not create wears or change inventory',async({page})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Explore in 3D',exact:true}).click();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Remove cap',exact:true}).click();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeEnabled();
 const before=await page.evaluate(()=>localStorage.getItem('scent-library.v1'));
 await page.getByRole('button',{name:'Spray',exact:true}).click();
 await expect(page.getByRole('button',{name:'Spraying…',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeEnabled();
 expect(await page.evaluate(()=>localStorage.getItem('scent-library.v1'))).toBe(before);
 await page.getByRole('button',{name:'Replace cap',exact:true}).click();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeDisabled();
});
test('a wear is visible in journal after a reload',async({page})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Record a wear',exact:true}).click();
 await page.getByRole('textbox',{name:'Your impressions',exact:true}).fill('A quiet evening test.');
 await page.getByRole('textbox',{name:'Longevity in hours (optional observation)',exact:true}).fill('5');
 await page.getByRole('button',{name:'Save wear',exact:true}).click();
 await page.getByRole('link',{name:'Journal',exact:true}).click();
 await expect(page.getByText('A quiet evening test.',{exact:true}).filter({visible:true})).toBeVisible();
 await page.reload();await expect(page.getByText('Your observed longevity: 5 hours',{exact:true})).toBeVisible();
});
test('cap control opens the interactive view directly from the product photo',async({page})=>{
 await page.getByRole('button',{name:'Explore Fucking Fabulous',exact:true}).click();
 await page.getByRole('button',{name:'Remove cap',exact:true}).click();
 await expect(page.getByRole('button',{name:'Replace cap',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Show product photograph',exact:true}).click();
 await expect(page.getByRole('button',{name:'Remove cap',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Spray',exact:true})).toBeDisabled();
});

test('rotation starts honestly and wishlist shortcut selects the correct tab',async({page})=>{
 await expect(page.getByRole('button',{name:'Start your wear journal',exact:true})).toBeVisible();
 await page.getByRole('link',{name:'Open wishlist',exact:true}).click();
 await expect(page.getByRole('button',{name:'Wishlist',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'New shelf',exact:false})).toHaveCount(0);
});
